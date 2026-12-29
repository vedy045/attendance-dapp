# BlockAttend

Built with AI help (Claude) from the concept design "Blockchain-Based Attendance Management System".

## Deployment

| Item | Value |
|---|---|
| Network | Sepolia public test network (chain 11155111) |
| Contract | [0x933eB04fDb914E3fD2057dBb2fd3A3c19063c0E0](https://sepolia.etherscan.io/address/0x933eB04fDb914E3fD2057dBb2fd3A3c19063c0E0) |
| Deployment transaction | [0xa7b045e1…85f541](https://sepolia.etherscan.io/tx/0xa7b045e13e405c9c7572dbbf7819f91f289d3c9a07e22914f2c5919b5885f541) |
| Block and time | 12430774, 28 December 2026, 15:36 UTC |
| Admin wallet | 0x3400ea4Dc6e6ecfeFc29EF8598F02c304A613949 |

The deployed bytecode was compared with a local build of `contracts/Attendance.sol` (Solidity 0.8.28, optimizer on, 200 runs) and matches. The source is verified on [Sourcify](https://repo.sourcify.dev/11155111/0x933eB04fDb914E3fD2057dBb2fd3A3c19063c0E0) as an exact match. It is not verified on Etherscan.

## Sepolia test run, 28 to 29 December 2026

One person tested all three roles with separate accounts. The student is made up.

| Step | Transaction |
|---|---|
| Student registered | [0x28fa13e2…992edd](https://sepolia.etherscan.io/tx/0x28fa13e2ec0d7b4f42ab0f029746a94ff107985750ed6dd3bafc795218992edd) |
| Lecturer added | [0xa5042716…d83ad9](https://sepolia.etherscan.io/tx/0xa5042716e060a93627afaf80388bb64ab7e782ff6c53887ba78956bc42d83ad9) |
| Course assigned | [0x76570d09…4b4928](https://sepolia.etherscan.io/tx/0x76570d096e32ad63d3748d942659e11ddeb01c8e88cb14d95319cdcdd44b4928) |
| Student enrolled | [0xa4e251b7…8e13f2](https://sepolia.etherscan.io/tx/0xa4e251b796898ade8265ff276f52b22325315985e8be239ddc517b486e8e13f2) |
| Session 1 opened for 60 minutes | [0x23bcbc70…95ef4c](https://sepolia.etherscan.io/tx/0x23bcbc70fa57e936793df2a26c68c91356bd8c320e8c1ef4e97ada2e9095ef4c) |
| Record 1: student checked in, Present | [0xc9b1ec53…ecfd37](https://sepolia.etherscan.io/tx/0xc9b1ec5315ef2cd5e88c49c87ef486367b97452057a706c38a39412000ecfd37) |
| Record 2: corrected to Late, linked to record 1 | [0x26f0f10f…037c3c](https://sepolia.etherscan.io/tx/0x26f0f10fbd92f82c90bd52c62687c641f4e7ec9db467231ca162aee219037c3c) |

The "Lecturer added" step was sent twice by accident. The repeat changed nothing. The guided page for this run is http://localhost:5173/run.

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
