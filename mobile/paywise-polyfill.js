// Runs before any other module: ES imports execute in order, so globals set here
// exist before App, @solana/web3.js or spl-token are evaluated.
import 'react-native-get-random-values'
import 'react-native-url-polyfill/auto'
import { Buffer } from 'buffer'

if (!global.Buffer) global.Buffer = Buffer
