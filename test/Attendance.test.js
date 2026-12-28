const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const id = (s) => ethers.id(s);
const COURSE = id("ITLBT801");
const REF = id("student-1|salt");
const REF2 = id("student-2|salt");
const REASON = id("arrived after roll call");
const HOUR = 3600;
const [, PRESENT, LATE, ABSENT] = [0, 1, 2, 3];

async function base() {
  const [admin, lecturer, otherLecturer, student, student2, stranger] = await ethers.getSigners();
  const c = await (await ethers.getContractFactory("Attendance")).deploy();
  await c.setLecturer(lecturer.address, true);
  await c.setLecturer(otherLecturer.address, true);
  await c.assignCourse(COURSE, lecturer.address);
  await c.registerStudent(student.address, REF);
  await c.registerStudent(student2.address, REF2);
  await c.enrol(COURSE, REF);
  return { c, admin, lecturer, otherLecturer, student, student2, stranger };
}

async function opened() {
  const f = await base();
  await f.c.connect(f.lecturer).openSession(COURSE, HOUR);
  return f;
}

describe("Admin", () => {
  it("makes the deployer the admin", async () => {
    const { c, admin } = await loadFixture(base);
    expect(await c.admin()).to.equal(admin.address);
  });
  it("blocks everyone else from admin actions", async () => {
    const { c, stranger } = await loadFixture(base);
    const x = c.connect(stranger);
    await expect(x.setLecturer(stranger.address, true)).to.be.revertedWithCustomError(c, "NotAdmin");
    await expect(x.registerStudent(stranger.address, id("x"))).to.be.revertedWithCustomError(c, "NotAdmin");
    await expect(x.assignCourse(COURSE, stranger.address)).to.be.revertedWithCustomError(c, "NotAdmin");
    await expect(x.enrol(COURSE, REF2)).to.be.revertedWithCustomError(c, "NotAdmin");
  });
  it("does not let a wallet or a reference be registered twice", async () => {
    const { c, student, stranger } = await loadFixture(base);
    await expect(c.registerStudent(student.address, id("new"))).to.be.revertedWithCustomError(c, "AlreadyRegistered");
    await expect(c.registerStudent(stranger.address, REF)).to.be.revertedWithCustomError(c, "AlreadyRegistered");
  });
  it("rejects empty values, unknown lecturers and unknown courses", async () => {
    const { c, stranger } = await loadFixture(base);
    await expect(c.setLecturer(ethers.ZeroAddress, true)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(c.registerStudent(stranger.address, ethers.ZeroHash)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(c.assignCourse(COURSE, stranger.address)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(c.enrol(id("no course"), REF)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(c.enrol(COURSE, id("nobody"))).to.be.revertedWithCustomError(c, "InvalidInput");
  });
});

describe("Sessions", () => {
  it("lets the course lecturer open a timed session", async () => {
    const { c, lecturer } = await loadFixture(base);
    await expect(c.connect(lecturer).openSession(COURSE, HOUR)).to.emit(c, "SessionOpened");
    const s = await c.getSession(1);
    expect(s.lecturer).to.equal(lecturer.address);
    expect(s.closesAt - s.opensAt).to.equal(BigInt(HOUR));
  });
  it("blocks other lecturers, students and the admin from opening one", async () => {
    const { c, admin, otherLecturer, student } = await loadFixture(base);
    for (const who of [admin, otherLecturer, student])
      await expect(c.connect(who).openSession(COURSE, HOUR)).to.be.revertedWithCustomError(c, "NotCourseLecturer");
  });
  it("enforces the shortest and longest duration", async () => {
    const { c, lecturer } = await loadFixture(base);
    const x = c.connect(lecturer);
    await expect(x.openSession(COURSE, 59)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(x.openSession(COURSE, 4 * HOUR + 1)).to.be.revertedWithCustomError(c, "InvalidInput");
    await x.openSession(COURSE, 60);
    await x.openSession(COURSE, 4 * HOUR);
  });
  it("lets only the session lecturer close early, and only once", async () => {
    const { c, lecturer, otherLecturer, student } = await loadFixture(opened);
    await expect(c.connect(otherLecturer).closeSession(1)).to.be.revertedWithCustomError(c, "NotSessionLecturer");
    await c.connect(lecturer).closeSession(1);
    await expect(c.connect(student).checkIn(1)).to.be.revertedWithCustomError(c, "SessionNotOpen");
    await expect(c.connect(lecturer).closeSession(1)).to.be.revertedWithCustomError(c, "SessionNotOpen");
  });
  it("stops a removed lecturer from acting", async () => {
    const { c, lecturer } = await loadFixture(opened);
    await c.setLecturer(lecturer.address, false);
    const x = c.connect(lecturer);
    await expect(x.openSession(COURSE, HOUR)).to.be.revertedWithCustomError(c, "NotCourseLecturer");
    await expect(x.closeSession(1)).to.be.revertedWithCustomError(c, "NotSessionLecturer");
    await expect(x.correctAttendance(1, REF, LATE, REASON)).to.be.revertedWithCustomError(c, "NotSessionLecturer");
  });
});

describe("Check-in", () => {
  it("records an enrolled student as present, by reference only", async () => {
    const { c, student } = await loadFixture(opened);
    await expect(c.connect(student).checkIn(1)).to.emit(c, "AttendanceRecorded").withArgs(1, 1, REF, PRESENT);
    const r = await c.getRecord(1);
    expect(r.studentRef).to.equal(REF);
    expect(r.recordedBy).to.equal(student.address);
    expect(r.previousId).to.equal(0);
  });
  it("blocks a second check-in", async () => {
    const { c, student } = await loadFixture(opened);
    await c.connect(student).checkIn(1);
    await expect(c.connect(student).checkIn(1)).to.be.revertedWithCustomError(c, "AlreadyRecorded");
  });
  it("blocks unregistered wallets and students who are not enrolled", async () => {
    const { c, student2, stranger } = await loadFixture(opened);
    await expect(c.connect(stranger).checkIn(1)).to.be.revertedWithCustomError(c, "NotAStudent");
    await expect(c.connect(student2).checkIn(1)).to.be.revertedWithCustomError(c, "NotEnrolled");
  });
  it("closes exactly at the time limit", async () => {
    const { c, student, student2 } = await loadFixture(opened);
    await c.enrol(COURSE, REF2);
    const { closesAt } = await c.getSession(1);
    await time.setNextBlockTimestamp(closesAt - 1n);
    await c.connect(student).checkIn(1);
    await time.setNextBlockTimestamp(closesAt);
    await expect(c.connect(student2).checkIn(1)).to.be.revertedWithCustomError(c, "SessionNotOpen");
  });
  it("rejects a session that does not exist", async () => {
    const { c, student } = await loadFixture(opened);
    await expect(c.connect(student).checkIn(99)).to.be.revertedWithCustomError(c, "UnknownSession");
  });
});

describe("Corrections", () => {
  it("adds a linked record and leaves the original unchanged", async () => {
    const { c, lecturer, student } = await loadFixture(opened);
    await c.connect(student).checkIn(1);
    const before = await c.getRecord(1);
    await expect(c.connect(lecturer).correctAttendance(1, REF, LATE, REASON))
      .to.emit(c, "AttendanceCorrected").withArgs(2, 1, REF, LATE, REASON);
    expect(await c.getRecord(1)).to.deep.equal(before);
    expect((await c.getRecord(2)).previousId).to.equal(1);
    expect(await c.latestRecordId(1, REF)).to.equal(2);
  });
  it("can mark an absence after the session, with no earlier record", async () => {
    const { c, lecturer } = await loadFixture(opened);
    await time.increase(HOUR + 1);
    await c.connect(lecturer).correctAttendance(1, REF, ABSENT, REASON);
    const r = await c.getRecord(1);
    expect(r.previousId).to.equal(0);
    expect(r.status).to.equal(ABSENT);
  });
  it("blocks students, the admin and other lecturers", async () => {
    const { c, admin, student, otherLecturer } = await loadFixture(opened);
    for (const who of [admin, student, otherLecturer])
      await expect(c.connect(who).correctAttendance(1, REF, LATE, REASON))
        .to.be.revertedWithCustomError(c, "NotSessionLecturer");
  });
  it("requires a reason, a real change and an enrolled student", async () => {
    const { c, lecturer, student } = await loadFixture(opened);
    await c.connect(student).checkIn(1);
    const x = c.connect(lecturer);
    await expect(x.correctAttendance(1, REF, LATE, ethers.ZeroHash)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(x.correctAttendance(1, REF, 0, REASON)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(x.correctAttendance(1, REF, PRESENT, REASON)).to.be.revertedWithCustomError(c, "SameStatus");
    await expect(x.correctAttendance(1, REF2, LATE, REASON)).to.be.revertedWithCustomError(c, "NotEnrolled");
  });
  it("rejects record numbers that do not exist", async () => {
    const { c } = await loadFixture(opened);
    await expect(c.getRecord(0)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(c.getRecord(1)).to.be.revertedWithCustomError(c, "InvalidInput");
  });
});
