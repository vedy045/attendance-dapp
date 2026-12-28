// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Attendance
/// @notice Tamper-evident attendance records. No names or registration numbers
///         are stored: each student appears only as a pseudonymous reference.
/// @dev This contract cannot prove that a student is physically in the room.
contract Attendance {
    enum Status { None, Present, Late, Absent, Excused }

    struct Session {
        bytes32 courseId;
        address lecturer;
        uint64 opensAt;
        uint64 closesAt;
    }

    struct Record {
        uint256 sessionId;
        bytes32 studentRef;
        Status status;
        uint64 timestamp;
        address recordedBy;
        uint256 previousId;  // 0 for a first record, otherwise the record it corrects
        bytes32 reasonHash;  // hash of the correction note, which stays off-chain
    }

    uint64 public constant MIN_DURATION = 1 minutes;
    uint64 public constant MAX_DURATION = 4 hours;

    address public immutable admin;
    uint256 public sessionCount;
    uint256 public recordCount;

    mapping(address => bool) public isLecturer;
    mapping(address => bytes32) public studentRefOf;
    mapping(bytes32 => address) public walletOf;
    mapping(bytes32 => address) public courseLecturer;
    mapping(bytes32 => mapping(bytes32 => bool)) public isEnrolled;
    mapping(uint256 => mapping(bytes32 => uint256)) public latestRecordId;

    mapping(uint256 => Session) private _sessions;
    mapping(uint256 => Record) private _records;

    event LecturerSet(address indexed lecturer, bool active);
    event StudentRegistered(address indexed wallet, bytes32 indexed studentRef);
    event CourseAssigned(bytes32 indexed courseId, address indexed lecturer);
    event StudentEnrolled(bytes32 indexed courseId, bytes32 indexed studentRef);
    event SessionOpened(uint256 indexed sessionId, bytes32 indexed courseId, address indexed lecturer, uint64 closesAt);
    event SessionClosed(uint256 indexed sessionId, uint64 closedAt);
    event AttendanceRecorded(uint256 indexed recordId, uint256 indexed sessionId, bytes32 indexed studentRef, Status status);
    event AttendanceCorrected(uint256 indexed recordId, uint256 indexed previousId, bytes32 indexed studentRef, Status status, bytes32 reasonHash);

    error NotAdmin();
    error NotCourseLecturer();
    error NotSessionLecturer();
    error NotAStudent();
    error NotEnrolled();
    error InvalidInput();
    error AlreadyRegistered();
    error UnknownSession();
    error SessionNotOpen();
    error AlreadyRecorded();
    error SameStatus();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    // ---------------------------------------------------------------- admin

    function setLecturer(address lecturer, bool active) external onlyAdmin {
        if (lecturer == address(0)) revert InvalidInput();
        isLecturer[lecturer] = active;
        emit LecturerSet(lecturer, active);
    }

    /// @notice Links one wallet to one reference. Neither can be reused.
    function registerStudent(address wallet, bytes32 studentRef) external onlyAdmin {
        if (wallet == address(0) || studentRef == bytes32(0)) revert InvalidInput();
        if (studentRefOf[wallet] != bytes32(0) || walletOf[studentRef] != address(0)) revert AlreadyRegistered();
        studentRefOf[wallet] = studentRef;
        walletOf[studentRef] = wallet;
        emit StudentRegistered(wallet, studentRef);
    }

    function assignCourse(bytes32 courseId, address lecturer) external onlyAdmin {
        if (courseId == bytes32(0) || !isLecturer[lecturer]) revert InvalidInput();
        courseLecturer[courseId] = lecturer;
        emit CourseAssigned(courseId, lecturer);
    }

    function enrol(bytes32 courseId, bytes32 studentRef) external onlyAdmin {
        if (courseLecturer[courseId] == address(0) || walletOf[studentRef] == address(0)) revert InvalidInput();
        isEnrolled[courseId][studentRef] = true;
        emit StudentEnrolled(courseId, studentRef);
    }

    // ------------------------------------------------------------- lecturer

    function openSession(bytes32 courseId, uint64 duration) external returns (uint256 sessionId) {
        if (!isLecturer[msg.sender] || courseLecturer[courseId] != msg.sender) revert NotCourseLecturer();
        if (duration < MIN_DURATION || duration > MAX_DURATION) revert InvalidInput();
        sessionId = ++sessionCount;
        uint64 opensAt = uint64(block.timestamp);
        _sessions[sessionId] = Session(courseId, msg.sender, opensAt, opensAt + duration);
        emit SessionOpened(sessionId, courseId, msg.sender, opensAt + duration);
    }

    function closeSession(uint256 sessionId) external {
        Session storage s = _existing(sessionId);
        _onlySessionLecturer(s);
        if (block.timestamp >= s.closesAt) revert SessionNotOpen();
        s.closesAt = uint64(block.timestamp);
        emit SessionClosed(sessionId, s.closesAt);
    }

    /// @notice Adds a new record linked to the earlier one, which is never changed.
    ///         With no earlier record, previousId is 0 (for example, marking an absence).
    function correctAttendance(uint256 sessionId, bytes32 studentRef, Status status, bytes32 reasonHash)
        external
        returns (uint256 recordId)
    {
        Session storage s = _existing(sessionId);
        _onlySessionLecturer(s);
        if (status == Status.None || reasonHash == bytes32(0)) revert InvalidInput();
        if (!isEnrolled[s.courseId][studentRef]) revert NotEnrolled();
        uint256 previousId = latestRecordId[sessionId][studentRef];
        if (previousId != 0 && _records[previousId].status == status) revert SameStatus();
        recordId = _addRecord(sessionId, studentRef, status, previousId, reasonHash);
        emit AttendanceCorrected(recordId, previousId, studentRef, status, reasonHash);
    }

    // -------------------------------------------------------------- student

    function checkIn(uint256 sessionId) external returns (uint256 recordId) {
        Session storage s = _existing(sessionId);
        bytes32 studentRef = studentRefOf[msg.sender];
        if (studentRef == bytes32(0)) revert NotAStudent();
        if (!isEnrolled[s.courseId][studentRef]) revert NotEnrolled();
        if (block.timestamp >= s.closesAt) revert SessionNotOpen();
        if (latestRecordId[sessionId][studentRef] != 0) revert AlreadyRecorded();
        recordId = _addRecord(sessionId, studentRef, Status.Present, 0, bytes32(0));
        emit AttendanceRecorded(recordId, sessionId, studentRef, Status.Present);
    }

    // -------------------------------------------------------------- reading

    function getSession(uint256 sessionId) external view returns (Session memory) {
        return _existing(sessionId);
    }

    function getRecord(uint256 recordId) external view returns (Record memory) {
        if (recordId == 0 || recordId > recordCount) revert InvalidInput();
        return _records[recordId];
    }

    // ------------------------------------------------------------- internal

    function _existing(uint256 sessionId) private view returns (Session storage s) {
        s = _sessions[sessionId];
        if (s.lecturer == address(0)) revert UnknownSession();
    }

    /// @dev A lecturer whose role was removed loses control of old sessions too.
    function _onlySessionLecturer(Session storage s) private view {
        if (msg.sender != s.lecturer || !isLecturer[msg.sender]) revert NotSessionLecturer();
    }

    function _addRecord(uint256 sessionId, bytes32 studentRef, Status status, uint256 previousId, bytes32 reasonHash)
        private
        returns (uint256 recordId)
    {
        recordId = ++recordCount;
        _records[recordId] =
            Record(sessionId, studentRef, status, uint64(block.timestamp), msg.sender, previousId, reasonHash);
        latestRecordId[sessionId][studentRef] = recordId;
    }
}
