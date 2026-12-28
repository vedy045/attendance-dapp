# Attendance DApp

Built with AI help (Claude) from the concept design "Blockchain-Based Attendance Management System".

## Deployment

| Item | Value |
|---|---|
| Network | Sepolia public test network (chain 11155111) |
| Contract | [0x933eB04fDb914E3fD2057dBb2fd3A3c19063c0E0](https://sepolia.etherscan.io/address/0x933eB04fDb914E3fD2057dBb2fd3A3c19063c0E0) |
| Deployment transaction | [0xa7b045e1…85f541](https://sepolia.etherscan.io/tx/0xa7b045e13e405c9c7572dbbf7819f91f289d3c9a07e22914f2c5919b5885f541) |
| Block and time | 12430774, 28 December 2026, 15:36 UTC |
| Admin wallet | 0x3400ea4Dc6e6ecfeFc29EF8598F02c304A613949 |

The deployed bytecode was compared with a local build of `contracts/Attendance.sol` (Solidity 0.8.28, optimizer on, 200 runs) and matches. The source is not published on Etherscan yet.

## What it does

| Who | Can do |
|---|---|
| Admin (the wallet that deploys) | Add lecturers, assign courses, register and enrol students |
| Lecturer | Open a timed session for their own course, close it early, add corrections |
| Student | Check in once per session, while it is open |
| Anyone | Read the audit trail |

**On-chain:** wallet addresses, student reference (a hash), course hash, session times, status, correction links, hash of the correction reason.

**Off-chain:** names, registration numbers, the institution secret, the wording of correction reasons.

## Try it on this computer

Use three terminals, all in this folder. Run `npm install` first if `node_modules` is missing.

1. `npm test` runs the 19 tests.
2. Terminal 1: `npm run node`
3. Terminal 2: `npm run deploy:local`
4. Terminal 3: `npm run web`, then open http://localhost:5173

Use Account 0 as admin, 1 as lecturer and 2 as student. This is a private test chain. It disappears when Terminal 1 stops, so it is not a public deployment.

## Use the Sepolia contract

1. Run `npm run web` and open http://localhost:5173 in the browser that has MetaMask.
2. Switch MetaMask to Sepolia. The contract address is already filled in. Click **Connect with MetaMask**.
3. Use separate MetaMask accounts for admin, lecturer and student. Each needs a little test ETH from a faucet.

To deploy a new copy, open http://localhost:5173/deploy. The wallet used becomes that copy's admin. Never share a recovery phrase or put a private key in this project.

## Evidence to save

- [ ] Your own `npm test` output
- [ ] Contract address, network and deployment transaction
- [ ] One transaction each: add lecturer, register student, open session, check in, correct
- [ ] One refused action, such as a second check-in
- [ ] The audit trail showing a correction linked to the original

## Design choices to decide and be able to explain

1. Is 1 minute to 4 hours the right session length?
2. Should only the session's lecturer make corrections, or should the admin approve them?
3. Should students pay gas with their own wallets? A real institution would probably need to cover it.
4. Your design recommends a permissioned Proof of Authority chain. Sepolia is a public test network. Explain why you used it for the prototype.

## Known limits

- It cannot prove that a student is in the room. Someone can share a wallet or check in remotely.
- The admin is one account that cannot be replaced. If its key is lost, nobody can add users. If it is stolen, false users can be added.
- There is no way to remove an enrolment or replace a student's lost wallet.
- Student references are pseudonymous, not anonymous. One student's records can be linked together, and a leaked secret would let someone guess registration numbers.
- A short or predictable correction reason can be guessed from its hash.
- It has not had a security audit. Do not use it with real student data.
