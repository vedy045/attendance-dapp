// Local deployment only. For a public test network, use Remix and MetaMask (see README).
const fs = require("fs");
const path = require("path");
const { ethers, artifacts } = require("hardhat");

async function main() {
  const c = await ethers.deployContract("Attendance");
  await c.waitForDeployment();
  const { abi } = await artifacts.readArtifact("Attendance");
  const web = path.join(__dirname, "..", "web");
  fs.writeFileSync(path.join(web, "abi.json"), JSON.stringify(abi, null, 1));
  fs.writeFileSync(path.join(web, "local.json"), JSON.stringify({ address: await c.getAddress() }));
  console.log("Attendance deployed locally at", await c.getAddress());
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
