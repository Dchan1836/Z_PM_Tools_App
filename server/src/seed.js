/** RISE VISN 1 and 2 roster, with the sample plan merged onto real facilities. */
import { extraDecisions, extraMeetings } from "./extraMeetings.js";
import { WAVE_ID, anchors, org as riseOrg } from "./roster.js";

const owner = (id) => id;

function task(partial) {
  return {
    level: 0,
    waveId: WAVE_ID,
    visnId: anchors.primary.visnId,
    siteId: anchors.primary.id,
    area: "Change Management",
    specialty: "",
    actualStart: "",
    actualEnd: "",
    percentComplete: null,
    trackerId: null,
    predecessorId: null,
    assignmentStatus: null,
    negotiable: false,
    proposedStart: "",
    proposedEnd: "",
    proposalComment: "",
    inReport: false,
    comments: [],
    ...partial,
  };
}

export function createSeed() {
  const users = [
    user("u-steve", "Steve", "Khan", "503-555-0100", "steve@zpm.local", "Super Admin", "organization", "Program lead", "number1pmapp"),
    user("u-bill", "Bill", "Ding", "503-555-0101", "bill.ding@zpm.local", "Project Manager", "project", "Change management"),
    user("u-john", "John", "Smith", "503-555-0102", "john.smith@zpm.local", "Tracker Editor", "tracker", "Devices"),
    user("u-harry", "Harry", "Leggs", "503-555-0103", "harry.leggs@zpm.local", "Task Owner", "", "Temp space and printers"),
    user("u-ivana", "Ivana", "Runn", "503-555-0104", "ivana.runn@zpm.local", "Task Owner", "", ""),
    user("u-jean", "Jean", "Poole", "503-555-0105", "jean.poole@zpm.local", "Task Owner", "", ""),
    user("u-dusty", "Dusty", "Carr", "503-555-0106", "dusty.carr@zpm.local", "Task Owner", "", ""),
    user("u-misty", "Misty", "Waters", "503-555-0107", "misty.waters@zpm.local", "Task Owner", "", ""),
    user("u-sally", "Sally", "Nguyen", "503-555-0108", "sally.nguyen@zpm.local", "Task Owner", "", ""),
    user("u-jerry", "Jerry", "Atrik", "503-555-0109", "jerry.atrik@zpm.local", "Task Owner", "", ""),
    user("u-rick", "Rick", "Shaw", "503-555-0110", "rick.shaw@zpm.local", "Task Owner", "", ""),
    user("u-kent", "Kent", "Strait", "503-555-0111", "kent.strait@zpm.local", "Task Owner", "", ""),
    user("u-oren", "Oren", "Jello", "503-555-0112", "oren.jello@zpm.local", "Task Owner", "", ""),
    user("u-drink", "Ivana", "Drinkalot", "503-555-0113", "ivana.drinkalot@zpm.local", "Task Owner", "", ""),
    user("u-dan", "Dan", "Druff", "503-555-0114", "dan.druff@zpm.local", "Task Owner", "", ""),
    user("u-ali", "Ali", "Katt", "503-555-0115", "ali.katt@zpm.local", "Task Owner", "", ""),
    user("u-carrie", "Carrie", "DaBabi", "503-555-0116", "carrie.dababi@zpm.local", "Task Owner", "", ""),
    user("u-kay", "Kay", "Bull", "503-555-0117", "kay.bull@zpm.local", "Task Owner", "", ""),
    user("u-jane", "Jane", "Doe", "503-555-0118", "jane.doe@zpm.local", "Task Owner", "", "Meeting participant"),
    user("u-johnny", "Johnny", "Vale", "503-555-0119", "johnny.vale@zpm.local", "Task Owner", "", ""),
    user("u-sam", "Sam", "Reed", "503-555-0120", "sam.reed@zpm.local", "Task Owner", "", ""),
    user("u-jenny", "Jenny", "Oaks", "503-555-0121", "jenny.oaks@zpm.local", "Task Owner", "", ""),
    user("u-admin", "Pat", "Moss", "503-555-0199", "pat.moss@zpm.local", "User Admin", "user", "Directory only"),
  ];

  const tasks = [
    task({
      id: "t1",
      pillar: "Change Management",
      area: "Change Management",
      name: "Supervisor Interviews",
      ownerId: "u-bill",
      plannedStart: "2026-11-06",
      actualStart: "2026-11-09",
      plannedEnd: "2026-11-19",
      actualEnd: "2026-11-20",
      assignmentStatus: "accepted",
      comments: [{ id: "c1", at: "2026-11-20", authorId: "u-bill", text: "Interviews complete. Findings filed." }],
    }),
    task({
      id: "t2",
      pillar: "Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: `${anchors.primary.system} - Execute Lease`,
      ownerId: "u-harry",
      plannedStart: "2026-11-08",
      actualStart: "2026-11-03",
      plannedEnd: "2026-11-04",
      actualEnd: "2026-11-05",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t3",
      pillar: "Change Management",
      area: "Change Management",
      name: "Change Characteristic Assessment",
      ownerId: "u-ivana",
      plannedStart: "2026-11-07",
      actualStart: "2026-11-07",
      plannedEnd: "2026-12-06",
      assignmentStatus: "proposed",
      proposedStart: "2026-12-01",
      proposedEnd: "2026-12-13",
      proposalComment: "Need the extra month for service-chief interviews.",
      negotiable: true,
    }),
    task({
      id: "t4",
      pillar: "Technical - End User Device Deployment",
      area: "Technical",
      specialty: "Printers",
      name: "Printer Deployment",
      ownerId: "u-john",
      plannedStart: "2026-11-09",
      actualStart: "2026-11-09",
      plannedEnd: "2026-11-21",
      percentComplete: 80,
      trackerId: "tr-printer",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t4a",
      level: 1,
      pillar: "Technical - End User Device Deployment",
      area: "Technical",
      specialty: "Printers",
      name: "Survey printer rooms",
      ownerId: "u-john",
      plannedStart: "2026-11-09",
      actualStart: "2026-11-09",
      plannedEnd: "2026-11-13",
      actualEnd: "2026-11-13",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t4b",
      level: 1,
      pillar: "Technical - End User Device Deployment",
      area: "Technical",
      specialty: "Printers",
      name: "Configure and stage printers",
      ownerId: "u-john",
      plannedStart: "2026-11-14",
      actualStart: "2026-11-15",
      plannedEnd: "2026-11-18",
      predecessorId: "t4a",
      assignmentStatus: "accepted",
      comments: [{ id: "c2", at: "2026-11-21", authorId: "u-john", text: "Label printer shipment is holding the last units." }],
    }),
    task({
      id: "t4c",
      level: 1,
      pillar: "Technical - End User Device Deployment",
      area: "Technical",
      specialty: "Printers",
      name: "Install printers on the floor",
      ownerId: "u-harry",
      plannedStart: "2026-11-19",
      actualStart: "2026-11-20",
      plannedEnd: "2026-11-21",
      predecessorId: "t4b",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t5",
      pillar: "Change Management",
      area: "Change Management",
      name: "Service Chief Update",
      ownerId: "u-jean",
      plannedStart: "2026-11-10",
      actualStart: "2026-11-10",
      plannedEnd: "2026-11-23",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t6",
      pillar: "Technical - Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: `${anchors.primary.system} - Cabling prep`,
      ownerId: "u-dusty",
      plannedStart: "2026-11-11",
      actualStart: "2026-11-04",
      plannedEnd: "2026-11-24",
      assignmentStatus: "pending",
      negotiable: true,
    }),
    task({
      id: "t7",
      level: 1,
      pillar: "Technical - Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: "Set up Temp Spaces",
      ownerId: "u-misty",
      plannedStart: "2026-11-12",
      actualStart: "2026-11-12",
      plannedEnd: "2026-11-25",
      percentComplete: 50,
      assignmentStatus: "accepted",
    }),
    task({
      id: "t8",
      level: 2,
      pillar: "Technical - Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: "Call Landlord",
      ownerId: "u-steve",
      plannedStart: "2026-12-01",
      plannedEnd: "2026-11-26",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t9",
      level: 2,
      pillar: "Technical - Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: "Set up meeting with Landlord",
      ownerId: "u-john",
      plannedStart: "2026-11-15",
      actualStart: "2026-11-15",
      plannedEnd: "2026-11-27",
      predecessorId: "t8",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t10",
      level: 2,
      pillar: "Technical - Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: "Sign agreement",
      ownerId: "u-steve",
      plannedStart: "2026-11-16",
      actualStart: "2026-11-16",
      plannedEnd: "2026-11-28",
      predecessorId: "t9",
      assignmentStatus: "accepted",
      comments: [{ id: "c3", at: "2026-11-22", authorId: "u-steve", text: "Waiting for docs from the landlord." }],
    }),
    task({
      id: "t11",
      level: 2,
      pillar: "Technical - Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: "Get approval from VA",
      ownerId: "u-sally",
      plannedStart: "2026-11-17",
      actualStart: "2026-11-17",
      plannedEnd: "2026-11-29",
      predecessorId: "t10",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t12",
      level: 1,
      pillar: "Technical - Temp Space",
      area: "Technical",
      specialty: "Facilities",
      name: `${anchors.primary.system} - VA Network setup`,
      ownerId: "u-jerry",
      plannedStart: "2026-11-24",
      actualStart: "2026-11-24",
      plannedEnd: "2026-11-30",
      predecessorId: "t6",
      assignmentStatus: "accepted",
    }),
    task({
      id: "t13",
      pillar: "Training",
      area: "Training",
      name: "URA Lockdown",
      ownerId: "u-rick",
      plannedStart: "2026-12-05",
      plannedEnd: "2026-12-07",
      inReport: true,
      siteId: anchors.visn1Other.id,
    }),
    task({
      id: "t14",
      pillar: "Training",
      area: "Training",
      name: "Super User Identification",
      ownerId: "u-kent",
      plannedStart: "2026-12-07",
      actualStart: "2026-11-02",
      plannedEnd: "2027-01-06",
      inReport: true,
    }),
    task({
      id: "t15",
      pillar: "Training",
      area: "Training",
      name: "Training Curriculum Mapping",
      ownerId: "u-oren",
      plannedStart: "2026-12-08",
      plannedEnd: "2027-01-07",
      inReport: true,
    }),
    task({
      id: "t16",
      pillar: "Medical Device Deployment",
      area: "Clinical",
      specialty: "Devices",
      name: "Deploy Medical Devices",
      ownerId: "u-drink",
      plannedStart: "2026-12-09",
      plannedEnd: "2027-01-08",
      trackerId: "tr-med",
    }),
    task({
      id: "t17",
      pillar: "Change Management",
      area: "Change Management",
      name: "Show and Tell",
      ownerId: "u-dan",
      plannedStart: "2026-12-09",
      plannedEnd: "2027-01-08",
      inReport: true,
    }),
    task({
      id: "t18",
      pillar: "Training",
      area: "Training",
      name: "Super user Training (SUT) Schedule build",
      ownerId: "u-ali",
      plannedStart: "2026-12-10",
      plannedEnd: "2027-01-09",
    }),
    task({
      id: "t19",
      pillar: "Training",
      area: "Training",
      name: "TMS Program Assignment",
      ownerId: "u-carrie",
      plannedStart: "2026-12-11",
      plannedEnd: "2027-01-10",
    }),
    task({
      id: "t20",
      pillar: "Training",
      area: "Training",
      name: "Instructor Lead Training Schedule Build",
      ownerId: "u-kay",
      plannedStart: "2026-12-12",
      plannedEnd: "2027-01-11",
      inReport: true,
    }),
    task({
      id: "t21",
      pillar: "Training",
      area: "Clinical",
      specialty: "Lab",
      name: "Health Registries Personnel submitted",
      ownerId: "",
      plannedStart: "2026-12-13",
      plannedEnd: "2027-01-12",
    }),
    task({
      id: "t22",
      pillar: "Training",
      area: "Clinical",
      specialty: "Lab",
      name: "Health Registries validation resources identified",
      ownerId: "",
      plannedStart: "2026-12-14",
      plannedEnd: "2027-01-13",
      inReport: true,
    }),
    task({
      id: "t23",
      pillar: "Training",
      area: "Clinical",
      specialty: "Lab",
      name: "Health Registries validation event kick off",
      ownerId: "",
      plannedStart: "2026-12-15",
      plannedEnd: "2027-01-14",
      inReport: true,
    }),
    task({
      id: "t24",
      pillar: "Change Management",
      area: "Change Management",
      name: "Change Readiness Questionnaire #2",
      ownerId: "",
      plannedStart: "2026-12-16",
      plannedEnd: "2027-01-15",
    }),
    task({
      id: "t25",
      pillar: "Training",
      area: "Training",
      name: "Service Line Chief (SLC) Manual Enrollment Sign-up",
      ownerId: "",
      plannedStart: "2026-12-17",
      plannedEnd: "2027-01-16",
      inReport: true,
    }),
    task({
      id: "t26",
      pillar: "Training",
      area: "Training",
      name: "TMS Schedule Load - SUT",
      ownerId: "",
      plannedStart: "2026-12-18",
      plannedEnd: "2027-01-17",
    }),
    task({
      id: "t27",
      pillar: "Change Management",
      area: "Change Management",
      name: "Show and Tell — Wave 2",
      ownerId: "",
      plannedStart: "2026-12-19",
      plannedEnd: "2027-01-18",
      siteId: anchors.visn2.id,
      visnId: anchors.visn2.visnId,
    }),
    task({
      id: "t28",
      pillar: "Training",
      area: "Training",
      name: "TMS ILT Manual Enrollment",
      ownerId: "",
      plannedStart: "2026-12-20",
      plannedEnd: "2027-01-19",
    }),
    task({
      id: "t29",
      pillar: "Training",
      area: "Training",
      name: "Super User Kickoff",
      ownerId: "",
      plannedStart: "2026-12-21",
      plannedEnd: "2027-01-20",
    }),
    task({
      id: "t30",
      pillar: "Training",
      area: "Training",
      name: "Super User Calls",
      ownerId: "",
      plannedStart: "2026-12-22",
      plannedEnd: "2027-01-21",
      inReport: true,
    }),
    task({
      id: "t31",
      pillar: "Training",
      area: "Training",
      name: "Classroom Set Up - location",
      ownerId: "",
      plannedStart: "2026-12-23",
      plannedEnd: "2027-01-22",
      inReport: true,
    }),
    task({
      id: "t32",
      pillar: "Training",
      area: "Training",
      name: "Classroom Set Up - hardware validation",
      ownerId: "",
      plannedStart: "2026-12-24",
      plannedEnd: "2027-01-23",
      inReport: true,
    }),
    task({
      id: "t33",
      pillar: "Technical - Care Aware",
      area: "Technical",
      specialty: "Devices",
      name: "MDI Connectivity Engine Term Server Connectivity",
      ownerId: "",
      plannedStart: "2026-12-25",
      plannedEnd: "2027-01-24",
      inReport: true,
    }),
    task({
      id: "t34",
      pillar: "Technical - Care Aware",
      area: "Technical",
      specialty: "Devices",
      name: "Vitals Link Parameter Validation",
      ownerId: "",
      plannedStart: "2026-12-26",
      plannedEnd: "2027-01-25",
      inReport: true,
    }),
    task({
      id: "t35",
      pillar: "Technical - Care Aware",
      area: "Technical",
      specialty: "Devices",
      name: "724 Access Viewer Solution install",
      ownerId: "",
      plannedStart: "2026-12-27",
      plannedEnd: "2027-01-26",
      inReport: true,
    }),
    task({
      id: "t36",
      pillar: "Technical - End Point Integration",
      area: "Technical",
      specialty: "Devices",
      name: "Install devices (Devices Peripherals, PCs)",
      ownerId: "u-bill",
      plannedStart: "2026-12-28",
      plannedEnd: "2027-01-27",
      inReport: true,
    }),
    task({
      id: "t37",
      pillar: "Technical - End Point Integration",
      area: "Technical",
      specialty: "Printers",
      name: "Printer Build and Test",
      ownerId: "u-ivana",
      plannedStart: "2026-12-29",
      plannedEnd: "2027-01-28",
      inReport: true,
    }),
    task({
      id: "t38",
      pillar: "Technical - End Point Integration",
      area: "Technical",
      specialty: "Scanners",
      name: "Barcode Scanner Calibration",
      ownerId: "u-harry",
      plannedStart: "2026-12-30",
      plannedEnd: "2027-01-25",
      siteId: anchors.visn2Other.id,
      visnId: anchors.visn2Other.visnId,
      assignmentStatus: "pending",
      negotiable: true,
      inReport: true,
    }),
    task({
      id: "t39",
      pillar: "Technical - End Point Integration",
      area: "Technical",
      specialty: "Devices",
      name: "Tracking Board Testing and Validation",
      ownerId: "u-jean",
      plannedStart: "2026-12-31",
      plannedEnd: "2027-01-29",
      inReport: true,
    }),
    task({
      id: "t40",
      pillar: "Technical - End Point Integration",
      area: "Technical",
      specialty: "Devices",
      name: "EPI IV Testing, Training & Hardware Validation",
      ownerId: "u-dusty",
      plannedStart: "2027-01-01",
      plannedEnd: "2027-01-30",
      inReport: true,
    }),
    task({
      id: "t41",
      pillar: "Technical - Image Migration",
      area: "Technical",
      specialty: "Imaging",
      name: "Cerner to perform Rapid Migration from Source Systems (Extraction DICOM)",
      ownerId: "u-jerry",
      plannedStart: "2027-01-02",
      plannedEnd: "2027-01-31",
      inReport: true,
    }),
    task({
      id: "t42",
      pillar: "Technical - Care Aware",
      area: "Technical",
      specialty: "Devices",
      name: "Vitals Link (Welch Allyn NCE) (Connectivity) (Enclave)",
      ownerId: "u-rick",
      plannedStart: "2027-01-03",
      plannedEnd: "2027-02-01",
      siteId: anchors.visn2.id,
      visnId: anchors.visn2.visnId,
      inReport: true,
    }),
    task({
      id: "t43",
      pillar: "Technical - Care Aware",
      area: "Technical",
      specialty: "Devices",
      name: "CareAware MDI/BMDI/VL Install & Validation",
      ownerId: "",
      plannedStart: "2027-01-04",
      plannedEnd: "2027-02-02",
      siteId: anchors.visn2Third.id,
      visnId: anchors.visn2Third.visnId,
    }),
    task({
      id: "t44",
      pillar: "Technical - Care Aware",
      area: "Technical",
      specialty: "Devices",
      name: "VL Parameter Testing",
      ownerId: "",
      plannedStart: "2027-01-05",
      plannedEnd: "2027-02-03",
      siteId: anchors.visn2.id,
      visnId: anchors.visn2.visnId,
    }),
  ];

  // Planned end before planned start on "Call Landlord" is how the sheet is dated
  // (start in December, end in November). Leave it so Late / window rules stay visible.

  const rollout = readinessFor(riseOrg);
  tasks.push(...rollout.tasks);

  const printerRows = [
    row("p1", { num: "1", room: "Nurse Station", nr: "New", type: "Laser", configured: "Yes", configDate: "2026-11-17", deployed: "Yes", comments: "Live" }),
    row("p2", { num: "2", room: "Doctor office", nr: "New", type: "Inkjet", configured: "No", configDate: "", deployed: "No", comments: "" }),
    row("p3", { num: "3", room: "Lobby", nr: "Replacement", type: "Laser", configured: "Yes", configDate: "2026-11-18", deployed: "Yes", comments: "" }),
  ];

  const bpRows = [
    deviceRow("b1", "BP Machine 1", "Complete", "Complete", "Complete"),
    deviceRow("b2", "BP Machine 2", "Complete", "Complete", ""),
    deviceRow("b3", "BP Machine 3", "Complete", "", ""),
    deviceRow("b4", "BP Machine 4", "", "", ""),
    deviceRow("b5", "BP Machine 5", "", "", ""),
  ];
  const cardioRows = [
    deviceRow("c1", "Cardio Machine 1", "Complete", "Complete", "Complete"),
    deviceRow("c2", "Cardio Machine 2", "Complete", "Complete", ""),
    deviceRow("c3", "Cardio Machine 3", "Complete", "Complete", "Complete"),
    deviceRow("c4", "Cardio Machine 4", "Complete", "Complete", ""),
    deviceRow("c5", "Cardio Machine 5", "Complete", "Complete", "Complete"),
    deviceRow("c6", "Cardio Machine 6", "Complete", "Complete", ""),
    deviceRow("c7", "Cardio Machine 7", "Complete", "", ""),
    deviceRow("c8", "Cardio Machine 8", "Complete", "Complete", ""),
  ];

  tasks.forEach((item, index) => {
    if (item.level == null || item.level < 0) item.level = 0;
    item.parentId = null;
    if (!item.level) return;
    for (let i = index - 1; i >= 0; i -= 1) {
      if ((tasks[i].level || 0) < item.level) {
        item.parentId = tasks[i].id;
        break;
      }
    }
    if (!item.parentId) item.level = 0;
  });

  const ownerLabel = (id) => {
    const person = users.find((item) => item.id === id);
    return person ? `${person.firstName} ${person.lastName}` : "";
  };

  const trackers = [
    {
      id: "tr-printer",
      name: "Printer Deployment",
      kind: "flat",
      parentId: null,
      taskId: "t4",
      columns: [
        col("num", "Printer number", "text", true, 0, 1),
        col("room", "Room", "text", true, 0, 2),
        col("nr", "New/Replace", "text", true, 0, 3),
        col("type", "Printer Type", "text", true, 0, 4),
        col("configured", "Configured", "status", true, 1, 5),
        col("configDate", "Config Date", "date", false, 0, 6),
        col("deployed", "Deployed", "status", true, 2, 7),
        col("comments", "Comments", "text", false, 0, 8),
      ],
      rows: printerRows,
    },
    {
      id: "tr-bp",
      name: "Child Tracker 1 — BP Machines",
      kind: "flat",
      parentId: "tr-med",
      taskId: "t16",
      columns: [
        col("item", "Item", "text", true, 0, 1),
        col("test1", "Test 1", "status", true, 1, 2),
        col("test2", "Test 2", "status", true, 2, 3),
        col("test3", "Test 3", "status", true, 3, 4),
      ],
      rows: bpRows,
    },
    {
      id: "tr-cardio",
      name: "Child Tracker 2 — Cardio Machines",
      kind: "flat",
      parentId: "tr-med",
      taskId: "t16",
      columns: [
        col("item", "Item", "text", true, 0, 1),
        col("test1", "Test 1", "status", true, 1, 2),
        col("test2", "Test 2", "status", true, 2, 3),
        col("test3", "Test 3", "status", true, 3, 4),
      ],
      rows: cardioRows,
    },
    {
      id: "tr-med",
      name: "Tracker - Medical Devices",
      kind: "parent",
      parentId: null,
      taskId: "t16",
      columns: [
        col("device", "Device", "text", true, 0, 1),
        col("model", "Model", "text", true, 0, 2),
        { ...col("test1", "Test 1", "rollup", false, 1, 3), childTrackerId: "", childColumnId: "test1" },
        { ...col("test2", "Test 2", "rollup", false, 2, 4), childTrackerId: "", childColumnId: "test2" },
        { ...col("test3", "Test 3", "rollup", false, 3, 5), childTrackerId: "", childColumnId: "test3" },
      ],
      rows: [
        { id: "m1", childTrackerId: "tr-bp", cells: { device: "BP Machines", model: "McKesson" } },
        { id: "m2", childTrackerId: "tr-cardio", cells: { device: "Cardio machine", model: "McKesson" } },
      ],
    },
  ];

  for (const root of tasks.filter((item) => !(item.level || 0))) {
    if (root.trackerId) continue;
    const id = `tr-plan-${root.id}`;
    const children = tasks.filter((item) => item.parentId === root.id);
    const source = children.length ? children : [root];
    const columns = [
      col(`${id}-task`, "Task", "text", true, 0, 1),
      col(`${id}-owner`, "Owner", "text", false, 0, 2),
      col(`${id}-start`, "Planned start", "date", false, 0, 3),
      col(`${id}-end`, "Planned end", "date", false, 0, 4),
      col(`${id}-status`, "Status", "status", false, 1, 5),
      col(`${id}-depends`, "Depends on", "text", false, 0, 6),
    ];
    const byId = Object.fromEntries(columns.map((column) => [column.name, column.id]));
    root.trackerId = id;
    trackers.push({
      id,
      name: root.name,
      kind: "flat",
      parentId: null,
      taskId: root.id,
      columns,
      rows: source.map((step, index) => {
        const prior = index > 0 ? source[index - 1] : null;
        const priorName = prior?.name || (step.predecessorId
          ? (tasks.find((item) => item.id === step.predecessorId)?.name || "")
          : "");
        return row(`${id}-r${index}`, {
          [byId.Task]: step.name || "",
          [byId.Owner]: ownerLabel(step.ownerId),
          [byId["Planned start"]]: step.plannedStart || "",
          [byId["Planned end"]]: step.plannedEnd || "",
          [byId.Status]: "",
          [byId["Depends on"]]: priorName,
        });
      }),
    });
  }

  return {
    users,
    org: riseOrg,
    project: {
      id: "prj-1",
      name: "VA RISE VISN 1 and 2",
      waveId: WAVE_ID,
      visnId: anchors.primary.visnId,
      siteId: anchors.primary.id,
      startDate: "2026-11-03",
      endDate: "2027-02-05",
      siteDetail: `${anchors.primary.name} (${anchors.primary.system}) is the home site. The roster covers every VISN 1 and VISN 2 facility, with health service area, VA healthcare system, and site category.`,
      leadership: "Steve Khan",
      revisedAt: "2026-11-24T16:00:00.000Z",
    },
    tasks,
    views: [
      {
        id: "view-harry",
        userId: "u-harry",
        name: `My ${anchors.primary.system} technical work`,
        filters: {
          waves: [WAVE_ID],
          visns: [anchors.primary.visnId],
          sites: [anchors.primary.id],
          areas: ["Technical"],
          specialties: [],
          owners: ["u-harry"],
        },
      },
    ],
    prefs: {
      "u-harry": {
        panels: [
          { kind: "site", id: anchors.primary.id },
          { kind: "pillar", id: "Training" },
        ],
      },
    },
    meetings: [
      {
        id: "mtg-1",
        title: "Printer Deployment",
        date: "2023-01-01",
        time: "1PM to 2 PM",
        facilitatorId: "u-john",
        participantIds: ["u-john", "u-jane", "u-harry"],
        taskId: "t4",
        isTemplate: true,
        source: "internal",
        fileName: "",
        ownerEmail: "john.smith@zpm.local",
        agenda: [
          {
            id: "ag-1",
            topic: "Label Printers",
            ownerId: "u-john",
            time: "20 Min",
            notes: "The label printers were ordered but there is a delay in the shipment.",
            isDecision: false,
            actions: [
              { id: "ai-1", action: "Contact label printer vendor", ownerId: "u-johnny", due: "2022-12-31", actualEnd: "" },
              { id: "ai-2", action: "Email techs", ownerId: "u-sam", due: "2023-01-01", actualEnd: "2023-01-02" },
              { id: "ai-3", action: "Schedule installation of data drops", ownerId: "u-jenny", due: "2026-12-04", actualEnd: "" },
            ],
          },
          {
            id: "ag-2",
            topic: "Laser Printers",
            ownerId: "u-harry",
            time: "10 Min",
            notes: "25 of the 75 laser printers were deployed.",
            isDecision: false,
            actions: [],
          },
          {
            id: "ag-3",
            topic: "Printer server",
            ownerId: "u-jane",
            time: "30 Min",
            notes: "The barcode printer deployment has been delayed due to the lack of data drops.",
            isDecision: true,
            actions: [],
          },
        ],
      },
      ...extraMeetings,
      ...rollout.meetings,
      {
        id: "mtg-upload",
        title: "Steering-committee-notes.pdf",
        date: "2026-10-02",
        time: "",
        facilitatorId: "",
        participantIds: [],
        taskId: "",
        isTemplate: false,
        source: "upload",
        fileName: "Steering-committee-notes.pdf",
        ownerEmail: "steve@zpm.local",
        agenda: [
          {
            id: "ag-up",
            topic: "Uploaded notes",
            ownerId: "u-steve",
            time: "",
            notes: "External steering notes uploaded into Z PM. Go-live window confirmed for summer 2027.",
            isDecision: false,
            actions: [],
          },
        ],
      },
    ],
    decisions: [
      {
        id: "dec-1",
        title: "Printer Deployment",
        date: "2023-01-01",
        ownerEmail: "jane.doe@zpm.local",
        source: "internal",
        fileName: "",
        meetingId: "mtg-1",
        agendaId: "ag-3",
        text: "The barcode printer deployment has been delayed due to the lack of data drops.",
      },
      ...extraDecisions,
    ],
    folders: [
      { id: "f-addd", name: "ADDD", created: "2026-01-02", modified: "2026-03-04", taskId: "" },
      { id: "f-bbbb", name: "BBBB", created: "2026-02-11", modified: "2026-02-11", taskId: "" },
      { id: "f-cccc", name: "cccc", created: "2026-04-05", modified: "2026-04-05", taskId: "" },
      { id: "f-print", name: "Printer Deployment", created: "2026-11-09", modified: "2026-11-21", taskId: "t4" },
    ],
    files: [
      { id: "file-1", folderId: "f-addd", name: "site-survey.pdf", created: "2026-01-02", modified: "2026-01-02" },
      { id: "file-2", folderId: "f-addd", name: "lease-draft.docx", created: "2026-03-04", modified: "2026-03-04" },
      { id: "file-3", folderId: "f-addd", name: "floor-plan.png", created: "2026-04-05", modified: "2026-04-09" },
      { id: "file-4", folderId: "f-print", name: "printer-cutover.xlsx", created: "2026-11-17", modified: "2026-11-21" },
    ],
    trackers,
    issues: [
      {
        id: "iss-1",
        taskId: "t4",
        title: "Label printer shipment",
        description: "Vendor pushed the label-printer ship date.",
        priority: "High",
        deadline: "2026-11-22",
        ownerId: "u-john",
        resolutionDate: "",
        status: "Open",
        notes: [
          { id: "n1", date: "2026-11-21", text: "Vendor confirmed a two-week slip.", authorId: "u-john" },
        ],
      },
      {
        id: "iss-2",
        taskId: "t4",
        title: "Data drops for barcode printers",
        description: "Several rooms still have no network drop.",
        priority: "Medium",
        deadline: "2026-12-01",
        ownerId: "u-jenny",
        resolutionDate: "",
        status: "Mitigating",
        notes: [],
      },
      {
        id: "iss-3",
        taskId: "t6",
        title: "Landlord document package",
        description: "Lease exhibits were incomplete.",
        priority: "Low",
        deadline: "2026-11-19",
        ownerId: "u-harry",
        resolutionDate: "2026-11-20",
        status: "Resolved",
        notes: [{ id: "n2", date: "2026-11-20", text: "Package received and filed.", authorId: "u-harry" }],
      },
      ...rollout.issues,
    ],
    reports: [
      {
        id: "rep-1",
        name: "Weekly training status",
        date: "2026-11-24",
        taskIds: ["t13", "t14", "t15", "t17", "t20"],
        customLines: [],
        saved: true,
      },
    ],
    messages: [],
  };
}

function user(id, firstName, lastName, phone, email, role, permission, comments, password = "demo") {
  return {
    id,
    firstName,
    lastName,
    phone,
    email,
    role,
    permission,
    comments,
    password,
  };
}

function col(id, name, dataType, required, milestone, order) {
  return { id, name, dataType, required, milestone, order };
}

function row(id, cells) {
  return { id, cells };
}

function deviceRow(id, item, test1, test2, test3) {
  return { id, cells: { item, test1, test2, test3 } };
}

export const DEMO_PASSWORD = "demo";
void owner;

function shiftIso(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** One short readiness package per healthcare system that does not already hold the detailed plan. */
function readinessFor(org) {
  const owners = ["u-bill", "u-harry", "u-john", "u-ivana", "u-jean", "u-dusty", "u-misty", "u-sally", "u-jerry", "u-rick", "u-kent", "u-oren"];
  const pillars = [
    ["Change Management", "Change Management", ""],
    ["Training", "Training", ""],
    ["Technical", "Technical", "Facilities"],
  ];
  const steps = ["Assess current state", "Prepare space and devices", "Confirm go-live readiness"];
  const modes = [
    { start: "2026-11-03", end: "2026-11-21", actual: true, done: true, status: "accepted", percent: 100 },
    { start: "2026-11-10", end: "2026-12-04", actual: true, done: false, status: "accepted", percent: 35 },
    { start: "2026-12-01", end: "2027-01-20", actual: true, done: false, status: "accepted", percent: 50 },
    { start: "2027-01-11", end: "2027-02-05", actual: false, done: false, status: "pending", percent: null },
  ];
  const occupied = new Set([anchors.primary.id, anchors.visn2.id, anchors.visn2Third.id]);
  const tasks = [];
  const issues = [];
  const meetings = [];
  const met = new Set();
  let index = 0;

  for (const wave of org.waves) {
    for (const visn of wave.visns) {
      const systems = new Map();
      for (const site of visn.sites) {
        if (!systems.has(site.system)) systems.set(site.system, []);
        systems.get(site.system).push(site);
      }
      for (const [system, sites] of systems) {
        const home = sites.find((site) => site.category === "VAMC") || sites[0];
        if (occupied.has(home.id)) continue;
        const mode = modes[index % modes.length];
        const bump = index % 5;
        const start = shiftIso(mode.start, bump);
        const end = shiftIso(mode.end, bump);
        const ownerId = owners[index % owners.length];
        const [pillar, area, specialty] = pillars[index % pillars.length];
        const parentId = `t-rise-${index}`;
        tasks.push(task({
          id: parentId,
          pillar,
          area,
          specialty,
          name: `${system} RISE readiness`,
          ownerId,
          waveId: wave.id,
          visnId: visn.id,
          siteId: home.id,
          plannedStart: start,
          plannedEnd: end,
          actualStart: mode.actual ? start : "",
          actualEnd: mode.done ? end : "",
          percentComplete: mode.percent,
          assignmentStatus: mode.status,
          negotiable: mode.status === "pending",
          inReport: index % 4 === 2,
          comments: index % 4 === 1 ? [{
            id: `c-rise-${index}`,
            at: "2026-12-08",
            authorId: ownerId,
            text: `${system} is still open past the planned end. The home site is ${home.name}.`,
          }] : [],
        }));
        steps.forEach((step, stepIndex) => {
          const stepStart = shiftIso(start, stepIndex * 6);
          const stepEnd = stepIndex === steps.length - 1 ? end : shiftIso(start, (stepIndex + 1) * 6);
          const plannedEnd = stepEnd < stepStart ? end : stepEnd;
          const started = mode.actual && stepStart <= "2026-12-15";
          const finished = mode.done || (index % 4 === 1 && stepIndex === 0);
          tasks.push(task({
            id: `${parentId}-${stepIndex}`,
            level: 1,
            pillar,
            area,
            specialty,
            name: step,
            ownerId,
            waveId: wave.id,
            visnId: visn.id,
            siteId: home.id,
            plannedStart: stepStart,
            plannedEnd,
            actualStart: started ? stepStart : "",
            actualEnd: finished ? plannedEnd : "",
            predecessorId: stepIndex ? `${parentId}-${stepIndex - 1}` : null,
            assignmentStatus: "accepted",
          }));
        });
        if (index % 8 === 1) {
          issues.push({
            id: `iss-rise-${index}`,
            taskId: parentId,
            title: `${system} readiness slipped`,
            description: `${home.name} is past the planned readiness date.`,
            priority: "High",
            deadline: end,
            ownerId,
            resolutionDate: "",
            status: "Open",
            notes: [{ id: `n-rise-${index}`, date: "2026-12-08", text: "Dates were not recovered in the last review.", authorId: ownerId }],
          });
        }
        if (!met.has(visn.id)) {
          met.add(visn.id);
          meetings.push({
            id: `mtg-rise-${visn.id}`,
            title: `VISN ${visn.name} readiness huddle`,
            date: "2026-12-10",
            time: "9AM to 9:30AM",
            facilitatorId: "u-steve",
            participantIds: ["u-steve", ownerId],
            taskId: parentId,
            isTemplate: false,
            source: "internal",
            fileName: "",
            ownerEmail: "steve@zpm.local",
            agenda: [{
              id: `ag-rise-${visn.id}`,
              topic: `${system} go-live window`,
              ownerId,
              time: "20 Min",
              notes: `${system} is the first healthcare system on the VISN ${visn.name} readiness list. Home site: ${home.name}.`,
              isDecision: false,
              actions: [{
                id: `ai-rise-${visn.id}`,
                action: `Confirm the ${system} site list`,
                ownerId,
                due: "2026-12-18",
                actualEnd: "",
              }],
            }],
          });
        }
        index += 1;
      }
    }
  }
  return { tasks, issues, meetings };
}
