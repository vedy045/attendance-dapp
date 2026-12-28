const SEPOLIA = "0xaa36a7";
const $ = (id) => document.getElementById(id);
const say = (text, kind = "") => { $("msg").textContent = text; $("msg").className = kind; };

$("deploy").onclick = async () => {
  $("deploy").disabled = true;
  let sent;
  try {
    if (!window.ethereum) throw new Error("MetaMask was not found. Open this page in the browser that has MetaMask.");
    say("Waiting for MetaMask…");
    await ethereum.request({ method: "eth_requestAccounts" });
    if ((await ethereum.request({ method: "eth_chainId" })) !== SEPOLIA)
      await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA }] });
    if ((await ethereum.request({ method: "eth_chainId" })) !== SEPOLIA) throw new Error("MetaMask is not on Sepolia. Nothing was sent.");
    const { abi, bytecode } = await (await fetch("/contract.json")).json();
    const signer = await new ethers.BrowserProvider(window.ethereum).getSigner();
    say(`Approve the contract creation in MetaMask.\nAdmin wallet: ${signer.address}`);
    const contract = await new ethers.ContractFactory(abi, bytecode, signer).deploy();
    sent = contract.deploymentTransaction().hash;
    say(`Sent. Waiting for confirmation…\nTransaction: ${sent}`);
    await contract.waitForDeployment();
    say(`Deployed.\nContract: ${await contract.getAddress()}\nTransaction: ${sent}`, "ok");
  } catch (e) {
    console.warn(e);
    const why = e.code === "ACTION_REJECTED" || e.code === 4001 ? "You cancelled it in MetaMask." : e.shortMessage ?? e.message;
    say(why + (sent ? `\nA transaction was already sent, so check it before trying again: ${sent}` : ""), "bad");
    $("deploy").disabled = !!sent; // avoid deploying twice by accident
  }
};
