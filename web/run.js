// Guided test run for one known deployment. Every transaction is approved in MetaMask.
const SEPOLIA = 11155111;
const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const CONTRACT = "0x933eB04fDb914E3fD2057dBb2fd3A3c19063c0E0";
const DEPLOY_BLOCK = 12430774;
const WHO = {
  Admin: "0x3400ea4Dc6e6ecfeFc29EF8598F02c304A613949",
  Lecturer: "0x3A07FDB676CD6d0372F1FDbd2B5DBde45d1c5dD0",
  Student: "0x98530F23a03864b27ECa5B6720f4D064A4c3fb36",
};
const COURSE = ethers.id("ITLBT801");
const REASON = "Arrived 20 minutes late";
const FUND = ethers.parseEther("0.005");
const LOW = ethers.parseEther("0.002");
const STATUS = ["None", "Present", "Late", "Absent", "Excused"];

const $ = (id) => document.getElementById(id);
const say = (text, kind = "") => { $("msg").textContent = text; $("msg").className = kind; };
const chain = new ethers.JsonRpcProvider(RPC, SEPOLIA, { staticNetwork: true, cacheTimeout: -1 });
let abi, reader, steps, refused = false;

async function readSteps() {
  const ref = await reader.studentRefOf(WHO.Student);
  if (ref === ethers.ZeroHash) throw new Error("The student is not registered on this contract.");
  const [isLecturer, courseLecturer, enrolled, count, lecturerBalance, studentBalance, block] = await Promise.all([
    reader.isLecturer(WHO.Lecturer), reader.courseLecturer(COURSE), reader.isEnrolled(COURSE, ref),
    reader.sessionCount(), chain.getBalance(WHO.Lecturer), chain.getBalance(WHO.Student), chain.getBlock("latest"),
  ]);
  const session = count ? await reader.getSession(count) : null;
  const recordId = count ? await reader.latestRecordId(count, ref) : 0n;
  const record = recordId ? await reader.getRecord(recordId) : null;
  const open = !!session && Number(session.closesAt) > Math.max(block.timestamp, Date.now() / 1000) + 30;
  const corrected = !!record && record.previousId !== 0n;
  const call = (role, method, ...args) => async () => (await contractFor(role))[method](...args);
  const fund = (role) => async () => (await signerFor("Admin")).sendTransaction({ to: WHO[role], value: FUND });
  return [
    { text: "Admin adds the lecturer", done: isLecturer, run: call("Admin", "setLecturer", WHO.Lecturer, true) },
    { text: "Admin assigns course ITLBT801", done: courseLecturer === WHO.Lecturer, run: call("Admin", "assignCourse", COURSE, WHO.Lecturer) },
    { text: "Admin enrols the student", done: enrolled, run: call("Admin", "enrol", COURSE, ref) },
    { text: "Admin sends the lecturer 0.005 test ETH for fees", done: corrected || lecturerBalance >= LOW, run: fund("Lecturer") },
    { text: "Admin sends the student 0.005 test ETH for fees", done: !!record || studentBalance >= LOW, run: fund("Student") },
    { text: "Lecturer opens a 60-minute session", done: open || !!record, run: call("Lecturer", "openSession", COURSE, 3600) },
    { text: "Student checks in", done: !!record, run: call("Student", "checkIn", count) },
    { text: "Student tries again and is refused (no transaction)", done: refused || corrected || (!!record && !open), check: async () => {
      try { await reader.checkIn.staticCall(count, { from: WHO.Student }); } catch (e) {
        if (e.revert?.name !== "AlreadyRecorded") throw e;
        refused = true;
        return `Second check-in refused by the contract: ${e.revert.name}. Take a screenshot now.`;
      }
      throw new Error("The second check-in was not refused.");
    } },
    { text: `Lecturer corrects the record to Late ("${REASON}")`, done: corrected, run: call("Lecturer", "correctAttendance", count, ref, 2, ethers.id(REASON)) },
  ];
}

async function signerFor(role) {
  if (!window.ethereum) throw new Error("MetaMask was not found. Open this page in the Chrome profile that has MetaMask.");
  const hex = "0x" + SEPOLIA.toString(16);
  const has = (list) => list.some((a) => a.toLowerCase() === WHO[role].toLowerCase());
  if (!has(await ethereum.request({ method: "eth_accounts" }))) {
    say("In MetaMask, tick Admin (Account 1), Lecturer and Student, then connect.");
    await ethereum.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
    if (!has(await ethereum.request({ method: "eth_accounts" })))
      throw new Error(`The ${role} account ${WHO[role]} is not connected. Click again and tick it in MetaMask.`);
  }
  if ((await ethereum.request({ method: "eth_chainId" })) !== hex)
    await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  if ((await ethereum.request({ method: "eth_chainId" })) !== hex) throw new Error("MetaMask is not on Sepolia. Nothing was sent.");
  say(`Confirm in MetaMask as ${role}: ${WHO[role]}`);
  return new ethers.BrowserProvider(window.ethereum).getSigner(WHO[role]);
}
const contractFor = async (role) => new ethers.Contract(CONTRACT, abi, await signerFor(role));

async function render() {
  steps = await readSteps();
  const at = steps.findIndex((s) => !s.done);
  $("steps").replaceChildren(...steps.map((s, i) => {
    const li = document.createElement("li");
    li.textContent = s.text + (s.done ? " ✓" : "");
    li.className = s.done ? "done" : i === at ? "now" : "";
    return li;
  }));
  $("next").textContent = at < 0 ? "All steps done" : `Do step ${at + 1}`;
  $("next").disabled = at < 0;
  await renderLog();
  return at;
}

async function renderLog() {
  const head = await chain.getBlockNumber(), logs = [];
  for (let from = DEPLOY_BLOCK; from <= head; from += 9000)
    logs.push(...await chain.getLogs({ address: CONTRACT, fromBlock: from, toBlock: Math.min(head, from + 8999) }));
  $("log").replaceChildren(...logs.map((l) => {
    const e = reader.interface.parseLog(l), a = e.args, tr = document.createElement("tr");
    const detail = { SessionOpened: () => `Session ${a.sessionId}`, AttendanceRecorded: () => `Record ${a.recordId}: ${STATUS[a.status]}`,
      AttendanceCorrected: () => `Record ${a.recordId}: ${STATUS[a.status]}, corrects record ${a.previousId}` }[e.name]?.() ?? "";
    tr.insertCell().textContent = e.name;
    tr.insertCell().textContent = detail;
    const link = document.createElement("a");
    link.href = "https://sepolia.etherscan.io/tx/" + l.transactionHash;
    link.target = "_blank"; link.rel = "noopener";
    link.textContent = l.transactionHash.slice(0, 12) + "…";
    tr.insertCell().append(link);
    return tr;
  }));
}

$("next").onclick = async () => {
  $("next").disabled = true;
  let sent;
  try {
    const before = steps.findIndex((s) => !s.done);
    const at = await render(); // read again first, so a finished step is never repeated
    $("next").disabled = true;
    if (at !== before) return say("Progress was updated. Click the button for the next step.");
    const step = steps[at];
    let text;
    if (step.check) text = await step.check();
    else {
      sent = (await step.run()).hash;
      say(`Sent. Waiting for Sepolia…\n${sent}`);
      const receipt = await chain.waitForTransaction(sent, 1, 180000);
      if (receipt?.status !== 1) throw new Error("The transaction failed.");
      text = `Step ${at + 1} done.\nTransaction: ${sent}`;
    }
    const left = await render();
    say(left < 0 ? text + "\nThe test run is complete. Take a screenshot of this page." : text, "ok");
  } catch (e) {
    console.warn(e);
    const rejected = e.code === "ACTION_REJECTED" || e.code === 4001;
    say((rejected ? "You cancelled it in MetaMask." : e.revert?.name ?? e.shortMessage ?? e.message)
      + (sent ? `\nA transaction was sent. Check it before trying again: ${sent}` : ""), "bad");
    await render().catch(() => { $("next").disabled = false; });
  }
};

(async () => {
  try {
    abi = await (await fetch("/abi.json")).json();
    reader = new ethers.Contract(CONTRACT, abi, chain);
    const at = await render();
    say(at < 0 ? "The test run is complete." : "Ready. Click the button to begin.", at < 0 ? "ok" : "");
  } catch (e) { console.warn(e); say("Could not read Sepolia. Refresh the page.\n" + (e.shortMessage ?? e.message), "bad"); }
})();
