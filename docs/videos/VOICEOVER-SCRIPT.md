# PayWise preview videos: voiceover script

Each line starts at the time shown and must finish before the next one, at a calm, clear pace.
The current audio is a placeholder (macOS "Samantha" voice). Record your own and replace it.

## Video 1: Overview (30 s)
| Start | On screen | Say |
|---|---|---|
| 0:00 | Logo | Meet PayWise. Paid in Solana tokens? Know what it's really worth. |
| 0:05 | Welcome screen | A token's price isn't what you can sell it for. PayWise checks. |
| 0:10 | Connect wallet | Connect any Solana wallet. PayWise never holds your keys or funds. |
| 0:15 | Offer form | Enter the token, the amount, and the haircut you'll accept. |
| 0:20 | Verdict | Then see your real pay, based on a live Jupiter quote. |
| 0:25 | End card | PayWise. Make every payday count. |

## Video 2: Check an offer (28 s)
| Start | On screen | Say |
|---|---|---|
| 0:00 | Title | Before you accept a token payment, check what it's really worth. |
| 0:05 | Pick token | Pick the token, like SOL, BONK or JUP, or scan the payer's QR code. |
| 0:11 | −7.2% verdict | Market says four hundred. You can actually get three seventy one. Fair to accept. |
| 0:16 | −22% verdict | Twenty two percent haircut? That's over your limit. Ask for USDC instead. |
| 0:22 | End card | No wallet needed to check. Try the demo with no real funds. |

## Video 3: How it works (26 s)
| Start | On screen | Say |
|---|---|---|
| 0:00 | Title | How does PayWise work? From an offer to covered bills. |
| 0:06 | Five steps | Check the offer. Sign the terms. Get paid. Convert to USDC. Reserve for your bills. |
| 0:13 | Built with | Built on Solana Mobile, with CoinGecko prices and Jupiter swap quotes. |
| 0:19 | End card | Your keys. Your money. Nothing moves without your approval. |

## Replacing the voice
Record one audio file per video with each line at its start time, then run:

    ffmpeg -i paywise-1-overview.mp4 -i my-voice-1.m4a -map 0:v -map 1:a -c:v copy -c:a aac -shortest out-1.mp4
