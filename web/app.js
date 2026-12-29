const $ = (id) => document.getElementById(id);
const STATUS = ["None", "Present", "Late", "Absent", "Excused"];
const ERRORS = {
  NotAdmin: "Only the admin can do this.",
  NotCourseLecturer: "Only the lecturer assigned to this course can open a session.",
  NotSessionLecturer: "Only the lecturer who opened this session can do this.",
  NotAStudent: "This wallet is not registered as a student.",
  NotEnrolled: "This student is not enrolled in the course.",
  InvalidInput: "A value is missing, unknown or out of range.",
  AlreadyRegistered: "This wallet or student reference is already registered.",
  UnknownSession: "That session does not exist.",
  SessionNotOpen: "That session is closed.",
  AlreadyRecorded: "Attendance is already recorded for this session.",
  SameStatus: "The record already has that status.",
};
// InvalidInput can have several causes, so say what to check for each action.
const INVALID_INPUT = {
  setLecturer: "Enter a valid lecturer wallet address.",
  assignCourse: "This wallet is not a lecturer yet. Use \"Add a lecturer\" first, then assign the course.",
  registerStudent: "Enter a valid student wallet address.",
  enrol: "This course has no lecturer yet. Use \"Assign a course\" first, then enrol the student.",
  openSession: "A session must stay open for 1 to 240 minutes.",
  correctAttendance: "Choose a status and enter a reason.",
};
const LOCAL_RPC = "http://127.0.0.1:8545";
let abi, contract, me;

const short = (h) => h.slice(0, 8) + "…" + h.slice(-4);
const when = (t) => new Date(Number(t) * 1000).toLocaleString();
const courseId = (code) => ethers.id(code.trim().toUpperCase());
const studentRef = (reg, salt) => ethers.id(reg.trim().toUpperCase() + "|" + salt);

function say(text, kind = "") { $("msg").textContent = text; $("msg").className = kind; }

function explain(e) {
  let name = e.revert?.name;
  const data = e.data ?? e.info?.error?.data?.data ?? e.info?.error?.data;
  if (!name && typeof data === "string") name = contract?.interface.parseError(data)?.name;
  if (name === "InvalidInput") return INVALID_INPUT[e.invocation?.method] ?? ERRORS[name];
  if (name) return ERRORS[name] ?? name;
  if (e.code === "ACTION_REJECTED") return "You cancelled the transaction.";
  return e.shortMessage ?? e.message;
}

async function guard(work) {
  const buttons = [...document.querySelectorAll("button")];
  buttons.forEach((b) => (b.disabled = true));
  try { await work(); } catch (e) { console.warn(e); say(explain(e), "bad"); }
  finally { buttons.forEach((b) => (b.disabled = false)); }
}

async function send(label, method, ...args) {
  say(label + ": waiting for confirmation…");
  await contract[method].staticCall(...args); // shows the contract's own error before any gas is spent
  const receipt = await (await contract[method](...args)).wait();
  say(`${label}: done. Transaction ${receipt.hash}`, "ok");
}

async function connect(signer) {
  const address = $("address").value.trim();
  if (!ethers.isAddress(address)) throw new Error("Enter a valid contract address.");
  if ((await signer.provider.getCode(address)) === "0x") throw new Error("There is no contract at that address on this network.");
  contract = new ethers.Contract(address, abi, signer);
  me = await signer.getAddress();
  await refresh();
  say("Connected.", "ok");
}

async function refresh() {
  const [admin, lecturer, ref, net] = await Promise.all([
    contract.admin(), contract.isLecturer(me), contract.studentRefOf(me), contract.runner.provider.getNetwork(),
  ]);
  const isStudent = ref !== ethers.ZeroHash;
  const roles = [admin === me && "admin", lecturer && "lecturer", isStudent && "student"].filter(Boolean);
  $("who").textContent = `${me} on chain ${net.chainId}. Role: ${roles.join(", ") || "none (can view the audit trail)"}.`;
  $("adminPanel").hidden = admin !== me;
  $("lecturerPanel").hidden = !lecturer;
  $("studentPanel").hidden = !isStudent;
  $("myRef").textContent = isStudent ? ref : "not registered";
  $("panels").hidden = $("audit").hidden = false;

  const ids = (n) => Array.from({ length: Math.min(Number(n), 50) }, (_, i) => Number(n) - i); // newest 50
  const [ns, nr] = await Promise.all([contract.sessionCount(), contract.recordCount()]);
  const sessions = await Promise.all(ids(ns).map(async (i) => [i, await contract.getSession(i)]));
  const records = await Promise.all(ids(nr).map(async (i) => [i, await contract.getRecord(i)]));
  fill($("sessions"), sessions.map(([i, s]) => [i, short(s.courseId), short(s.lecturer), when(s.opensAt), when(s.closesAt)]));
  fill($("records"), records.map(([i, r]) => [i, r.sessionId, { full: r.studentRef }, STATUS[r.status], when(r.timestamp), short(r.recordedBy), r.previousId ? "No. " + r.previousId : "First record"]));
}

function fill(body, rows) {
  body.replaceChildren(...rows.map((cells) => {
    const tr = document.createElement("tr");
    for (const c of cells) {
      const td = tr.insertCell();
      if (c.full) { const code = document.createElement("code"); code.textContent = c.full; td.append(code); }
      else td.textContent = c;
    }
    return tr;
  }));
  if (!rows.length) body.insertRow().insertCell().textContent = "None yet";
}

function onForm(id, work) {
  $(id).addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    guard(async () => { await work(f); await refresh(); });
  });
}

onForm("fLecturer", (f) => send("Add lecturer", "setLecturer", f.wallet.trim(), true));
onForm("fCourse", (f) => send("Assign course", "assignCourse", courseId(f.course), f.wallet.trim()));
onForm("fStudent", async (f) => {
  const ref = studentRef(f.reg, f.salt);
  const wallet = ethers.getAddress(f.wallet.trim());
  // Already registered with this wallet: only enrol, so a student can join a second course.
  if ((await contract.walletOf(ref)) !== wallet) await send("Register student", "registerStudent", wallet, ref);
  await send("Enrol student", "enrol", courseId(f.course), ref);
});
onForm("fOpen", (f) => send("Open session", "openSession", courseId(f.course), Number(f.minutes) * 60));
onForm("fClose", (f) => send("Close session", "closeSession", f.session));
onForm("fCorrect", (f) => send("Correction", "correctAttendance", f.session, f.ref.trim(), f.status, ethers.id(f.reason.trim())));
onForm("fCheck", (f) => send("Check in", "checkIn", f.session));
$("refresh").onclick = () => guard(refresh);

$("connectWallet").onclick = () => guard(async () => {
  if (!window.ethereum) throw new Error("MetaMask was not found in this browser.");
  await connect(await new ethers.BrowserProvider(window.ethereum).getSigner());
});
$("connectLocal").onclick = () => guard(async () => {
  await connect(await new ethers.JsonRpcProvider(LOCAL_RPC, undefined, { cacheTimeout: -1 }).getSigner($("account").value));
});
window.ethereum?.on?.("accountsChanged", () => location.reload());
window.ethereum?.on?.("chainChanged", () => location.reload());

(async () => {
  abi = await (await fetch("/abi.json")).json();
  try { // the local chain is optional
    const { address } = await (await fetch("/local.json")).json();
    const res = await fetch(LOCAL_RPC, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_accounts","params":[]}' });
    const { result } = await res.json();
    result.slice(0, 6).forEach((a, i) => $("account").add(new Option(`Account ${i}: ${a}`, a)));
    $("address").value = address;
  } catch { $("localBox").hidden = true; }
})();
