import type { AdminApproval, AdminManuscript, AdminManuscriptStatus, AdminManuscriptVersion, AdminQrStatus, AdminRepositoryStatus } from "../../../types/admin";
import { mockPrograms } from "./academicStructure";
import { fullName, mockUsers } from "./users";
import { addDays, atTime } from "./dates";

// Fictional research titles written for UI demonstration. Authors are either
// sample student accounts ("usr-…") or names on imported legacy records.
type ManuscriptSeed = [title: string, programId: string, academicYear: string, status: AdminManuscriptStatus, authors: string[], keywords: string[]];

const seeds: ManuscriptSeed[] = [
  ["Barangay Health Record Management System with SMS Appointment Reminders for Ormoc City Health Centers", "prog-bsit", "2026-2027", "submitted", ["usr-020", "usr-021"], ["health information system", "SMS notification", "barangay health centers"]],
  ["A Web-Based Equipment Borrowing and Inventory System for Campus Laboratories", "prog-bsit", "2026-2027", "under_adviser_review", ["usr-022", "usr-025"], ["inventory management", "laboratory equipment", "web application"]],
  ["Predicting Student Attrition in Tertiary Institutions Using Random Forest Classification", "prog-bsis", "2026-2027", "revision_required", ["usr-023"], ["student attrition", "random forest", "educational data mining"]],
  ["Mobile-Based Disaster Preparedness Information App for Coastal Barangays", "prog-bsis", "2026-2027", "under_department_head_review", ["usr-024"], ["disaster preparedness", "mobile application", "coastal communities"]],
  ["Sentiment Analysis of Student Feedback on Flexible Learning Using Naive Bayes", "prog-bsis", "2025-2026", "approved", ["usr-023", "usr-024"], ["sentiment analysis", "Naive Bayes", "flexible learning"]],
  ["Automated Attendance Monitoring Using QR Codes and Facial Verification", "prog-bsit", "2025-2026", "approved", ["usr-020", "usr-022"], ["attendance monitoring", "QR code", "facial verification"]],
  ["An Online Thesis Scheduling and Panel Assignment System", "prog-bsit", "2024-2025", "archived", ["Jhon Rey Cuyos", "Marjorie Palen"], ["scheduling system", "thesis defense", "panel assignment"]],
  ["Geographic Information System for Mapping Dengue Cases in Ormoc City", "prog-bsit", "2023-2024", "archived", ["Lyka Mae Cañizares", "Arvin Tisoy", "Jean Rose Abao"], ["geographic information system", "dengue surveillance", "public health"]],
  ["Inventory and Point-of-Sale System for Sari-Sari Stores with Offline Synchronization", "prog-bsit", "2024-2025", "approved", ["Neil Bryan Opeña", "Clarisse Daguman"], ["point-of-sale", "offline synchronization", "micro-enterprises"]],
  ["Chatbot-Assisted Enrollment Inquiry System Using Natural Language Processing", "prog-bsis", "2022-2023", "archived", ["Reymark Sagarino"], ["chatbot", "natural language processing", "enrollment services"]],

  ["Structural Assessment of Reinforced Concrete School Buildings Using Rebound Hammer Testing", "prog-bsce", "2026-2027", "submitted", ["usr-026"], ["structural assessment", "rebound hammer", "school buildings"]],
  ["Design of a Solar-Powered Irrigation Pump for Upland Rice Farms", "prog-bsee", "2026-2027", "under_adviser_review", ["usr-030"], ["solar irrigation", "photovoltaic pump", "upland rice"]],
  ["Utilization of Rice Husk Ash as Partial Cement Replacement in Concrete Hollow Blocks", "prog-bsce", "2026-2027", "revision_required", ["usr-027"], ["rice husk ash", "concrete hollow blocks", "compressive strength"]],
  ["Energy Audit of Selected Academic Buildings in a State University Campus", "prog-bsee", "2026-2027", "under_department_head_review", ["usr-028"], ["energy audit", "power consumption", "energy efficiency"]],
  ["Fabrication of a Pedal-Operated Coconut Husk Decorticator", "prog-bsme", "2025-2026", "approved", ["usr-029"], ["coconut husk", "decorticator", "machine design"]],
  ["Traffic Flow Analysis of a Signalized Downtown Intersection Using Microsimulation", "prog-bsce", "2025-2026", "approved", ["usr-026", "usr-027"], ["traffic flow", "microsimulation", "signalized intersection"]],
  ["Flood Hazard Mapping of a Small River Basin Using HEC-RAS", "prog-bsce", "2024-2025", "archived", ["Junrey Dagondon", "Mae Ann Coquilla"], ["flood hazard", "HEC-RAS", "hydraulic modeling"]],
  ["Design and Performance Testing of a Biomass Gasifier Cookstove", "prog-bsme", "2023-2024", "archived", ["Kevin Lariosa", "Ruel Panuncillon"], ["biomass gasifier", "cookstove", "thermal efficiency"]],
  ["IoT-Based Transformer Load Monitoring for Rural Electric Cooperatives", "prog-bsee", "2025-2026", "approved", ["usr-028"], ["Internet of Things", "transformer load", "electric cooperatives"]],
  ["Comparative Study of Locally Available Aggregates for Asphalt Pavement Mixtures", "prog-bsce", "2022-2023", "archived", ["Glenn Ponferrada", "Irish Lagumbay"], ["aggregates", "asphalt mixture", "pavement design"]],

  ["Effectiveness of Mother Tongue-Based Instruction in Grade 2 Reading Comprehension", "prog-beed", "2026-2027", "submitted", ["usr-031"], ["mother tongue-based instruction", "reading comprehension", "early grades"]],
  ["Game-Based Learning Activities and Mathematics Achievement of Grade 8 Learners", "prog-bsed-math", "2026-2027", "under_adviser_review", ["usr-032"], ["game-based learning", "mathematics achievement", "junior high school"]],
  ["Problem-Solving Strategies and Math Anxiety Among Junior High School Students", "prog-bsed-math", "2026-2027", "revision_required", ["usr-033"], ["problem solving", "math anxiety", "junior high school"]],
  ["Use of Localized Big Books in Developing Early Literacy Among Kindergarten Learners", "prog-beed", "2026-2027", "under_department_head_review", ["usr-035"], ["localized materials", "big books", "early literacy"]],
  ["Parental Involvement and Academic Performance of Grade 4 Pupils in Modular Learning", "prog-beed", "2025-2026", "approved", ["usr-031"], ["parental involvement", "modular learning", "academic performance"]],
  ["Teachers' Readiness for Inclusive Education in Public Elementary Schools", "prog-beed", "2024-2025", "archived", ["Mylene Sabanal", "Joan Escalante"], ["inclusive education", "teacher readiness", "elementary schools"]],
  ["Error Analysis of Grade 10 Students in Solving Quadratic Equations", "prog-bsed-math", "2025-2026", "approved", ["usr-032", "usr-033"], ["error analysis", "quadratic equations", "mathematics education"]],
  ["Work Immersion Experiences of Senior High School TVL Students", "prog-btled", "2023-2024", "archived", ["Ma. Cecilia Bontuyan"], ["work immersion", "TVL track", "senior high school"]],
  ["Digital Literacy of Pre-Service Teachers in a State University", "prog-bsed-math", "2024-2025", "approved", ["Jovelyn Mahinay", "Ricky Daffon"], ["digital literacy", "pre-service teachers", "teacher education"]],
  ["Reading Interventions for Struggling Readers in Multigrade Classes", "prog-beed", "2022-2023", "archived", ["Arlene Tumanda"], ["reading intervention", "multigrade classes", "struggling readers"]],

  ["Development of an Engine Fault Diagnostic Trainer for Automotive Laboratory Instruction", "prog-bit-auto", "2026-2027", "submitted", ["usr-036"], ["engine diagnostics", "instructional trainer", "automotive technology"]],
  ["Arduino-Based Smart Battery Charger with Overcharge Protection", "prog-bit-elx", "2026-2027", "under_adviser_review", ["usr-038"], ["Arduino", "battery charger", "overcharge protection"]],
  ["Fuel Consumption Analysis of Motorcycles Using Locally Blended Bioethanol", "prog-bit-auto", "2026-2027", "revision_required", ["usr-037"], ["bioethanol", "fuel consumption", "motorcycles"]],
  ["Automatic Fish Pond Water Quality Monitoring Using pH and Turbidity Sensors", "prog-bit-elx", "2026-2027", "under_department_head_review", ["usr-039"], ["water quality", "sensor network", "aquaculture"]],
  ["Fabrication of a Low-Cost Wheel Alignment Tool for Small Repair Shops", "prog-bit-auto", "2025-2026", "approved", ["usr-036", "usr-037"], ["wheel alignment", "tool fabrication", "repair shops"]],
  ["Solar-Powered Street Lighting with Motion Sensing for Barangay Roads", "prog-bit-elx", "2025-2026", "approved", ["usr-038"], ["street lighting", "solar power", "motion sensor"]],
  ["Assessment of Safety Practices in Automotive Repair Shops", "prog-bit-auto", "2024-2025", "archived", ["Rolando Bagaipo", "Jun Mark Ladion"], ["occupational safety", "repair shops", "automotive services"]],
  ["Microcontroller-Based Egg Incubator with Temperature and Humidity Control", "prog-bit-elx", "2023-2024", "archived", ["Christopher Ygot"], ["egg incubator", "microcontroller", "humidity control"]],
  ["Rehabilitation of Electronic Trainer Boards for Laboratory Use", "prog-bit-elx", "2024-2025", "approved", ["Edgar Sanchez", "Ronnie Abapo"], ["electronic trainers", "equipment rehabilitation", "laboratory instruction"]],
  ["Tire Wear Patterns of Public Utility Jeepneys in Western Leyte", "prog-bit-auto", "2022-2023", "archived", ["Ramil Oliverio"], ["tire wear", "public utility jeepneys", "vehicle maintenance"]],

  ["Customer Satisfaction with Food Service Quality in Local Restaurants", "prog-bshm", "2026-2027", "submitted", ["usr-040"], ["customer satisfaction", "food service quality", "restaurants"]],
  ["Utilization of Sweet Potato Flour in Pastry Products", "prog-bshm", "2026-2027", "under_adviser_review", ["usr-041"], ["sweet potato flour", "product development", "pastry"]],
  ["Tourist Perception of a Lake Natural Park as an Ecotourism Destination", "prog-bstm", "2026-2027", "revision_required", ["usr-042"], ["ecotourism", "tourist perception", "natural parks"]],
  ["Community-Based Tourism Potential of Coastal Barangays", "prog-bstm", "2026-2027", "under_department_head_review", ["usr-043"], ["community-based tourism", "coastal barangays", "tourism planning"]],
  ["Food Safety Knowledge of Street Food Vendors", "prog-bshm", "2025-2026", "approved", ["usr-040", "usr-041"], ["food safety", "street food vendors", "sanitation practices"]],
  ["Online Booking Behavior of Domestic Travelers After the Pandemic", "prog-bstm", "2025-2026", "approved", ["usr-042", "usr-043"], ["online booking", "domestic travel", "consumer behavior"]],
  ["Sustainable Practices of Small Hotels and Resorts in Western Leyte", "prog-bshm", "2024-2025", "archived", ["Rosemarie Gallardo", "Kathleen Pilapil"], ["sustainable tourism", "hotel operations", "green practices"]],
  ["Development of Malunggay-Enriched Bread for School Feeding Programs", "prog-bshm", "2023-2024", "archived", ["Jasmin Opalla", "Diane Luayon"], ["malunggay", "bread fortification", "school feeding"]],
  ["Service Quality of Front Office Staff in Selected Hotels", "prog-bshm", "2024-2025", "approved", ["Charmaine Udtohan"], ["service quality", "front office", "hotel operations"]],
  ["Festival Tourism and the Local Economy: A Case Study of a City Fiesta", "prog-bstm", "2022-2023", "archived", ["Ivy Dumaguit", "Bryan Coloma"], ["festival tourism", "local economy", "cultural events"]],
];

const departmentText: Record<string, { method: string; beneficiary: string }> = {
  "dept-it": { method: "The researchers followed an agile development approach and evaluated the output using the ISO/IEC 25010 software quality model with end users and IT practitioners.", beneficiary: "offices and organizations considering similar information systems" },
  "dept-eng": { method: "Data were gathered through field measurements, laboratory testing, and design computations following applicable engineering standards.", beneficiary: "local engineers and planners in making evidence-based design decisions" },
  "dept-educ": { method: "A descriptive-correlational design was used with respondents selected through stratified random sampling, and data were analyzed using descriptive statistics and Pearson correlation.", beneficiary: "teachers and school administrators in improving instruction" },
  "dept-indtech": { method: "A working prototype was fabricated and tested in repeated trials, and its performance was rated by instructors and industry practitioners.", beneficiary: "technical instructors and small enterprises adopting practical technologies" },
  "dept-hm": { method: "Survey questionnaires and key informant interviews were administered to respondents, and results were analyzed using weighted mean and thematic analysis.", beneficiary: "hospitality and tourism stakeholders in improving services" },
};

const users = new Map(mockUsers.map(user => [user.id, user]));
const nameOf = (id: string) => { const user = users.get(id); return user ? fullName(user) : id; };
const staffFor = (departmentId: string, role: "adviser" | "department_head") =>
  mockUsers.filter(user => user.role === role && user.departmentId === departmentId);

const inWorkflow = (status: AdminManuscriptStatus) => status !== "approved" && status !== "archived";

function firstSubmission(academicYear: string, index: number, status: AdminManuscriptStatus) {
  const endYear = Number(academicYear.slice(5));
  if (academicYear === "2026-2027") {
    // Later workflow stages started earlier in the term.
    const offset = { submitted: 48, under_adviser_review: 38, revision_required: 28, under_department_head_review: 12 }[status as string] ?? 0;
    return atTime(addDays("2026-08-17", offset + (index % 5)), 8 + (index % 9), (index * 13) % 60);
  }
  // Last year's cohort finished in the second semester; older records follow the same calendar.
  const termStart = academicYear === "2025-2026" ? "2026-03-02" : `${endYear}-01-12`;
  return atTime(addDays(termStart, (index * 3) % 45), 9 + (index % 7), (index * 17) % 60);
}

function buildManuscript([title, programId, academicYear, status, authorRefs, keywords]: ManuscriptSeed, index: number): AdminManuscript {
  const program = mockPrograms.find(item => item.id === programId)!;
  const departmentId = program.departmentId;
  const imported = !authorRefs[0].startsWith("usr-");
  const advisers = staffFor(departmentId, "adviser");
  const activeAdvisers = advisers.filter(user => user.status === "Active");
  const adviser = (inWorkflow(status) ? activeAdvisers : advisers)[index % (inWorkflow(status) ? activeAdvisers.length : advisers.length)];
  const head = staffFor(departmentId, "department_head")[0];
  const submittedAt = firstSubmission(academicYear, index, status);
  const hasRevisionCycle = status === "revision_required" || (!imported && !inWorkflow(status) && index % 2 === 0)
    || (status === "under_department_head_review" && index % 2 === 1);

  const versions: AdminManuscriptVersion[] = [{ version: 1, submittedAt, note: imported ? "Final approved copy imported from legacy records" : "Initial manuscript submission" }];
  const approvals: AdminApproval[] = [];
  let cursor = submittedAt;
  if (hasRevisionCycle) {
    cursor = addDays(submittedAt, 6, 15);
    approvals.push({ stage: "Adviser", reviewer: fullName(adviser), decision: "Revision requested", date: cursor });
    if (status !== "revision_required") {
      cursor = addDays(cursor, 7, 10);
      versions.push({ version: 2, submittedAt: cursor, note: "Revised methodology and updated references" });
    }
  }
  if (status === "under_department_head_review" || !inWorkflow(status)) {
    cursor = addDays(cursor, 5, 14);
    approvals.push({ stage: "Adviser", reviewer: fullName(adviser), decision: "Approved", date: cursor });
  }
  if (!inWorkflow(status)) {
    cursor = addDays(cursor, 6, 10);
    approvals.push({ stage: "Department Head", reviewer: fullName(head), decision: "Approved", date: cursor });
  }

  const n = index + 1;
  const qrFailed = [18, 35].includes(index);
  const qrPending = index === 48;
  const qrStatus: AdminQrStatus = inWorkflow(status) ? "Not generated" : qrFailed ? "Generation failed" : qrPending ? "Pending generation" : "Valid";
  const repositoryStatus: AdminRepositoryStatus = inWorkflow(status) ? "Not yet published"
    : status === "archived" ? "Archived" : imported ? "Pending archival" : "Published";
  const department = departmentText[departmentId];

  return {
    id: "ms-" + String(n).padStart(3, "0"),
    title, departmentId, programId, academicYear, status, keywords, versions, approvals, imported,
    authors: authorRefs.map(ref => ref.startsWith("usr-") ? nameOf(ref) : ref),
    authorIds: imported ? [] : authorRefs,
    adviserId: adviser.id,
    adviserName: fullName(adviser),
    submittedAt,
    abstract: `This study examines ${keywords[0]} with particular attention to ${keywords[1]} in the context of ${keywords[2]}. ${department.method} `
      + (inWorkflow(status) ? "Preliminary results are presented in the current manuscript version and remain subject to review." : "Results showed favorable outcomes across the evaluated criteria, and the researchers recommend wider pilot adoption.")
      + ` The findings are intended to guide ${department.beneficiary}.`,
    repositoryStatus, qrStatus,
    qrId: qrStatus === "Valid" ? `DEMO-QR-${academicYear.slice(5)}-${String(n).padStart(4, "0")}` : null,
  };
}

export const mockManuscripts: AdminManuscript[] = seeds.map(buildManuscript);

/** Date the department head approved the manuscript, if it has been approved. */
export const approvedAt = (manuscript: AdminManuscript) =>
  manuscript.approvals.find(approval => approval.stage === "Department Head")?.date ?? null;
