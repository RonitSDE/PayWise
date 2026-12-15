import assert from 'node:assert/strict'
import test from 'node:test'
import { USDC_MINT_DEVNET } from '../../shared/constants.ts'
import { SignedMessage } from '../../shared/messages.ts'
import type { ParsedTransaction } from '../src/chain/verification.ts'
import { loadConfig } from '../src/config/config.ts'
import { summarizeIntelligence, type RawIntelligenceParts } from '../src/domain/intelligence.ts'
import { createProviders } from '../src/providers/index.ts'
import { createRadarService } from '../src/services/radarService.ts'
import { createWallet, encodeBase58, SOL, startApp, USDC } from './helpers.ts'

const now = 1800000000000
const owner = '11111111111111111111111111111111'
const sender = SOL
const mint = USDC
const signature = encodeBase58(Buffer.alloc(64, 9))
const other = encodeBase58(Buffer.alloc(64, 8))

const pool = (n: number) => ({ relationships: { base_token: { data: { id: `solana_${mint}` } } }, attributes: { reserve_in_usd: String(n) } })
const info = {
  data: {
    attributes: {
      address: mint,
      holders: { distribution_percentage: { top_10: '55' }, last_updated: new Date(now - 1000).toISOString() },
      mint_authority: 'yes' as unknown,
      freeze_authority: 'no' as unknown,
    },
  },
}
const ohlcv = {
  data: { attributes: { ohlcv_list: Array.from({ length: 24 }, (_, i) => [now / 1000 - (i + 1) * 3600, 1, 1.25, 1, 1.1, 100]) } },
}
const sellTrade = {
  kind: 'sell',
  from_token_address: mint,
  to_token_address: SOL,
  volume_in_usd: '10',
  block_timestamp: new Date(now - 1000).toISOString(),
}
const trades = { data: Array.from({ length: 10 }, () => ({ attributes: { ...sellTrade } })) }
const none: RawIntelligenceParts = { pools: null, info: null, ohlcv: null, trades: null }

test('intelligence uses actual sampled evidence and flags concentration and range', () => {
  const r = summarizeIntelligence(mint, { pools: { data: [pool(90), pool(10)] }, info, ohlcv, trades }, now)
  assert.equal(r.signals.topPoolSharePct, 90)
  assert.equal(r.signals.top10HolderPct, 55)
  assert.equal(r.signals.hourlyRangePct, 25)
  assert.equal(r.signals.sellVolumeSharePct, 100)
  assert.equal(r.signals.freezeAuthority, 'none reported')
  assert.equal(r.warnings.length, 5)
  assert.deepEqual(r.missing, [])
})

test('missing evidence is unknown rather than zero or safe', () => {
  const r = summarizeIntelligence(mint, none, now)
  assert.equal(r.signals.topPoolSharePct, null)
  assert.equal(r.signals.top10HolderPct, null)
  assert.equal(r.signals.mintAuthority, 'unknown')
  assert.equal(r.signals.hourlyRangePct, null)
  assert.equal(r.missing.length, 5)
  assert.deepEqual(r.warnings, [])
})

test('wrong mint, stale holders, incomplete candles, unrelated pools and stale trades are ignored', () => {
  const r = summarizeIntelligence(
    mint,
    {
      pools: { data: [{ attributes: { reserve_in_usd: '100' } }] },
      info: { data: { attributes: { ...info.data.attributes, address: SOL } } },
      ohlcv: { data: { attributes: { ohlcv_list: [[now / 1000, 1, 9, 1, 1, 100]] } } },
      trades: { data: [{ attributes: { ...sellTrade, block_timestamp: new Date(now - 90000000).toISOString() } }] },
    },
    now,
  )
  assert.equal(r.signals.topPoolSharePct, null)
  assert.equal(r.signals.top10HolderPct, null)
  assert.equal(r.signals.hourlyRangePct, null)
  assert.equal(r.signals.sellVolumeSharePct, null)
  const stale = structuredClone(info)
  stale.data.attributes.holders.last_updated = new Date(now - 8 * 86400000).toISOString()
  assert.equal(summarizeIntelligence(mint, { ...none, info: stale }, now).signals.top10HolderPct, null)
})

test('provider deduplicates intelligence calls, masks optional endpoint failures and enforces upstream budget', async () => {
  let calls = 0
  const p = createProviders(
    loadConfig({ COINGECKO_API_KEY: 'secret', UPSTREAM_REQUESTS_PER_MINUTE: '4' }),
    async (url, init) => {
      calls++
      assert.equal((init!.headers as Record<string, string>)['x-cg-pro-api-key'], 'secret')
      return { ok: !url.includes('/info'), status: 403, json: async () => ({ data: [] }) }
    },
  )
  const [a, b] = await Promise.all([p.intelligence(mint), p.intelligence(mint)])
  assert.deepEqual(a, b)
  assert.equal(calls, 4)
  assert.equal(a.signals.top10HolderPct, null)
  assert.ok(!JSON.stringify(a).includes('secret'))
  await assert.rejects(() => p.market(SOL), /budget exhausted/)
  assert.equal(calls, 4)
})

// ── Payday Radar ──────────────────────────────────────────────────────────────

const bal = (who: string, amount: string) => ({ owner: who, mint, accountIndex: who === sender ? 2 : 3, uiTokenAmount: { amount } })
const transfer: ParsedTransaction = {
  slot: 1,
  blockTime: now / 1000 - 1,
  transaction: {
    message: {
      accountKeys: [{ pubkey: sender, signer: true }, { pubkey: owner, signer: false }, { pubkey: 'sourceATA' }, { pubkey: 'destATA' }],
      instructions: [
        {
          program: 'spl-token',
          parsed: { type: 'transferChecked', info: { source: 'sourceATA', destination: 'destATA', authority: sender, mint, tokenAmount: { amount: '50' } } },
        },
      ],
    },
  },
  meta: { err: null, preTokenBalances: [bal(sender, '100'), bal(owner, '0')], postTokenBalances: [bal(sender, '50'), bal(owner, '50')] },
}
const noTransfer: ParsedTransaction = { ...transfer, transaction: { message: { ...transfer.transaction!.message!, instructions: [] } } }
const query = { owner, sender, mint, amount: '50', since: now - 60000 }
const entry = (sig: string, blockTime = now / 1000 - 1) => ({ signature: sig, blockTime, err: null as unknown })

test('radar exact matching, skips old/failed transfers, caches concurrent requests, filters claimed payment', async () => {
  let queries = 0
  let reads = 0
  let claimed = false
  const radar = createRadarService({
    clock: () => now,
    isClaimed: () => claimed,
    chain: {
      signaturesForAddress: async (address, limit) => {
        queries++
        assert.equal(address, sender)
        assert.equal(limit, 12)
        return [entry(signature), entry(other), entry('old', now / 1000 - 120), { ...entry('failed'), err: 'bad' }]
      },
      transaction: async (s) => {
        reads++
        return s === signature ? transfer : noTransfer
      },
    },
  })
  const [a, b] = await Promise.all([radar.watch(query), radar.watch(query)])
  assert.deepEqual(a, b)
  assert.deepEqual(a.matches.map((m) => m.signature), [signature])
  assert.equal(queries, 1)
  assert.equal(reads, 2)
  claimed = true
  assert.equal((await radar.watch(query)).matches.length, 0)
  assert.equal(queries, 1)
})

test('radar on devnet matches a USDC offer paid in devnet USDC, as the payment claim does', async () => {
  const devnet = JSON.parse(JSON.stringify(transfer).replaceAll(mint, USDC_MINT_DEVNET)) as ParsedTransaction
  const chain = {
    signaturesForAddress: async () => [entry(signature)],
    transaction: async () => devnet,
  }
  const onDevnet = createRadarService({ clock: () => now, network: 'devnet', chain })
  assert.deepEqual((await onDevnet.watch(query)).matches.map((m) => m.signature), [signature])
  const onMainnet = createRadarService({ clock: () => now, chain })
  assert.equal((await onMainnet.watch(query)).matches.length, 0)
})

test('radar rejects invalid amount, self-payment, future or old start', async () => {
  const radar = createRadarService({ clock: () => now, chain: {} as never })
  for (const patch of [{ amount: '0' }, { sender: owner }, { since: now + 100000 }, { since: now - 86400001 }])
    await assert.rejects(() => radar.watch({ ...query, ...patch }))
})

test('radar marks missing transaction or RPC error as incomplete, never a match', async () => {
  const radar = createRadarService({
    clock: () => now,
    chain: {
      signaturesForAddress: async () => [entry(signature), entry(other)],
      transaction: async (s) => {
        if (s === signature) return null
        throw Error('RPC offline')
      },
    },
  })
  const r = await radar.watch(query)
  assert.equal(r.limited, true)
  assert.deepEqual(r.matches, [])
})

// ── Reserve ownership proof ───────────────────────────────────────────────────

test('reserve proof rejects forged, expired, and address-substituted signatures', async () => {
  const reserveWallet = createWallet()
  const reserve = reserveWallet.address
  const app = await startApp()
  const proof = (at: number) => ({ owner, reserve, at, authorization: reserveWallet.sign(SignedMessage.reserveOwnership({ owner, reserve, at })) })
  try {
    const valid = proof(Date.now())
    const { status, body } = await app.post('/v1/reserve/proof', valid)
    assert.equal(status, 200)
    assert.equal(body.verified, true)
    assert.equal(body.reserve, reserve)
    assert.equal((await app.post('/v1/reserve/proof', { ...valid, owner: sender })).status, 403)
    assert.equal((await app.post('/v1/reserve/proof', { ...valid, authorization: signature })).status, 403)
    assert.equal((await app.post('/v1/reserve/proof', proof(Date.now() - 600000))).status, 400)
  } finally {
    await app.close()
  }
})

test('documented yes/no authority flags and unknown values are not misclassified', () => {
  for (const [value, expected] of [
    ['yes', 'reported'],
    ['no', 'none reported'],
    [null, 'unknown'],
    ['unknown', 'unknown'],
    ['unexpected', 'unknown'],
  ] as const) {
    const row = structuredClone(info)
    row.data.attributes.mint_authority = value
    assert.equal(summarizeIntelligence(mint, { ...none, info: row }, now).signals.mintAuthority, expected)
  }
})

test('unrelated and direction-inconsistent trades are excluded', () => {
  const rows = [{ ...sellTrade, from_token_address: SOL }, { ...sellTrade, kind: 'buy' }, { ...sellTrade }]
  const r = summarizeIntelligence(mint, { ...none, trades: { data: rows.map((attributes) => ({ attributes })) } }, now)
  assert.equal(r.signals.tradesSampled, 1)
  assert.equal(r.signals.sellVolumeSharePct, 100)
})
