# Attendance DApp

Built with AI help (Claude) from the concept design "Blockchain-Based Attendance Management System".
Not yet deployed to a public network.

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

## Deploy it yourself on Sepolia

1. In MetaMask, use a wallet that holds no real money. Switch to Sepolia and get free test ETH from a faucet. Never share the recovery phrase or put a private key in this project.
2. Open https://remix.ethereum.org, create `Attendance.sol` and paste in `contracts/Attendance.sol`.
3. Compile with version 0.8.28.
4. In Deploy & Run, choose the injected provider (MetaMask) and check that it shows chain 11155111. Deploy and confirm in MetaMask.
5. Save the contract address and transaction hash. Look both up on https://sepolia.etherscan.io.
6. Run `npm run web`, open the page in the browser that has MetaMask, paste the address and connect.
7. Use separate MetaMask accounts for admin, lecturer and student. Each needs a little test ETH.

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
