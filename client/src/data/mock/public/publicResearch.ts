import type { PublicResearchRecord } from "../../../types/publicResearch";

// Fictional sample records for the public preview. No public repository endpoint exists yet;
// replace this collection inside services/publicRepositoryService.ts when one is available.
type Seed = [
  id: string, title: string, department: string, program: string, category: string,
  keywords: string, authors: string, adviser: string, year: number, addedAt: string, abstract: string,
];

const currentSeeds: Seed[] = [
  ["web-research-repository-manuscript-system", "Development of a Web-Based Research Repository and Manuscript Management System", "Computer Studies", "BS Information Technology", "Capstone Project",
    "research repository, manuscript management, digital preservation", "Juan Dela Cruz, Maria Santos, Carlo Reyes", "Arnel Dacillo, MIT", 2026, "2026-09-28",
    "This study presents the development of a centralized web-based platform designed to improve research manuscript submission, review, and institutional preservation. The system supports role-based review by advisers and department heads and issues a repository identifier for each approved manuscript. User acceptance testing with students and faculty rated the system highly in functional suitability and usability."],
  ["sms-barangay-health-records", "Barangay Health Record Management System with SMS Appointment Reminders", "Computer Studies", "BS Information Technology", "Capstone Project",
    "health information system, SMS notification, barangay health centers", "Kristine Joy Remedio, John Paul Elizon", "Jocelyn Superable, MSIT", 2026, "2026-09-15",
    "Barangay health workers in two pilot centers relied on paper logbooks to track maternal and child health visits. The researchers developed a record management system that sends SMS reminders for scheduled check-ups and immunizations. Evaluation using the ISO/IEC 25010 model showed that health workers found the system efficient and easy to learn."],
  ["student-attrition-random-forest", "Predicting Student Attrition Using Random Forest Classification", "Computer Studies", "BS Information Systems", "Applied Research",
    "student attrition, random forest, educational data mining", "Jerome Lapinig, Angelica Sabandal", "Arnel Dacillo, MIT", 2025, "2026-06-02",
    "Anonymized academic and enrollment records of four student cohorts were used to train a random forest model that identifies students at risk of leaving their program. The model achieved an accuracy of 87 percent on held-out data, with first-year grades and attendance as the most influential features. The study recommends early advising interventions guided by the model's risk indicators."],
  ["rice-husk-ash-hollow-blocks", "Utilization of Rice Husk Ash as Partial Cement Replacement in Concrete Hollow Blocks", "Engineering", "BS Civil Engineering", "Experimental Research",
    "rice husk ash, concrete hollow blocks, compressive strength", "Christian Mabilin, Rhea Mae Taboada", "Ferdinand Bacalso, MSCE", 2026, "2026-08-21",
    "Concrete hollow blocks were produced with rice husk ash replacing 0, 5, 10, and 15 percent of cement by weight. Specimens were tested for compressive strength and water absorption at 7, 14, and 28 days. Blocks with 10 percent replacement met the minimum strength requirement for non-load-bearing walls while reducing cement consumption."],
  ["solar-irrigation-pump-upland-rice", "Design of a Solar-Powered Irrigation Pump for Upland Rice Farms", "Engineering", "BS Electrical Engineering", "Design Project",
    "solar irrigation, photovoltaic pump, upland rice", "Kenneth Arcenal, Ralph Lauren Basadre", "Gemma Oledan, MEE", 2025, "2026-05-11",
    "Upland rice farmers depend on rainfall and diesel pumps for irrigation during dry months. This project sized and tested a photovoltaic water pumping system for a one-hectare farm based on crop water requirements and local solar irradiance. Field tests showed the system delivered the required daily volume on clear and partly cloudy days."],
  ["coconut-husk-decorticator", "Fabrication of a Pedal-Operated Coconut Husk Decorticator", "Engineering", "BS Mechanical Engineering", "Design Project",
    "coconut husk, decorticator, machine design", "Jessa Ompad, Mark Anthony Duero", "Ferdinand Bacalso, MSCE", 2025, "2026-04-20",
    "Small coconut farmers often discard husks because manual fiber extraction is slow. A pedal-operated decorticator was designed and fabricated from locally available materials. Performance tests recorded a mean output of 4.2 kilograms of fiber per hour, about three times the rate of manual extraction."],
  ["mother-tongue-reading-comprehension", "Effectiveness of Mother Tongue-Based Instruction in Grade 2 Reading Comprehension", "Education", "Bachelor of Elementary Education", "Quasi-Experimental Research",
    "mother tongue-based instruction, reading comprehension, early grades", "Princess Calunod, Jonalyn Dagatan", "Nestor Lumapas, EdD", 2026, "2026-09-02",
    "This quasi-experimental study compared the reading comprehension of Grade 2 learners taught with mother tongue-based materials against those taught primarily in Filipino. Post-test scores of the experimental group were significantly higher in literal and inferential comprehension. Teachers reported higher learner participation during story discussions."],
  ["error-analysis-quadratic-equations", "Error Analysis of Grade 10 Students in Solving Quadratic Equations", "Education", "BSEd major in Mathematics", "Descriptive Research",
    "error analysis, quadratic equations, mathematics education", "Lovely Joy Ebarle, Ariel Pongasi", "Imelda Cabahug, PhD", 2025, "2026-03-30",
    "Written solutions of 120 Grade 10 students were analyzed using Newman's error analysis framework. Transformation and process skill errors were the most frequent, particularly in factoring and applying the quadratic formula. The study proposes targeted remediation activities focused on representing word problems as equations."],
  ["parental-involvement-modular-learning", "Parental Involvement and Academic Performance of Grade 4 Pupils in Modular Learning", "Education", "Bachelor of Elementary Education", "Correlational Research",
    "parental involvement, modular learning, academic performance", "Princess Calunod", "Nestor Lumapas, EdD", 2025, "2026-02-17",
    "A descriptive-correlational design was used to examine how parental involvement related to the academic performance of Grade 4 pupils during modular distance learning. Supervision of study time and communication with teachers showed significant positive correlations with general weighted averages. The findings support structured parent orientation programs."],
  ["engine-fault-diagnostic-trainer", "Development of an Engine Fault Diagnostic Trainer for Automotive Laboratory Instruction", "Industrial Technology", "BIT major in Automotive Technology", "Developmental Research",
    "engine diagnostics, instructional trainer, automotive technology", "Rodel Cabigas, Jeffrey Lamoste", "Danilo Españo, MAT", 2026, "2026-10-05",
    "Automotive laboratory classes lacked equipment for safely simulating common engine sensor faults. The researchers built a trainer that lets instructors introduce faults through a switch panel while students diagnose them with a scan tool. Instructors and industry technicians rated the trainer very acceptable in functionality, safety, and instructional value."],
  ["solar-street-lighting-motion", "Solar-Powered Street Lighting with Motion Sensing for Barangay Roads", "Industrial Technology", "BIT major in Electronics Technology", "Developmental Research",
    "street lighting, solar power, motion sensor", "Alvin Tagalog, Ronalyn Catayas", "Rowena Tumulak, MAT", 2025, "2026-05-26",
    "A solar street light that dims when no motion is detected was developed for unlit barangay roads. Field testing over thirty nights showed that motion-based dimming extended battery autonomy from one to nearly three nights without sunlight. Residents reported improved perceived safety along the test road."],
  ["food-safety-street-vendors", "Food Safety Knowledge and Practices of Street Food Vendors", "Industrial Technology", "BIT major in Food Technology", "Descriptive Research",
    "food safety, street food vendors, sanitation practices", "Camille Saberon, Hazel Ann Monterola", "Danilo Españo, MAT", 2025, "2026-01-19",
    "Survey questionnaires and direct observation were used to assess food safety knowledge and handling practices among sixty street food vendors. Most vendors had adequate knowledge of personal hygiene but inconsistent practices in temperature control and water use. The study recommends short practical training sessions in coordination with the city health office."],
];

const historicalSeeds: Seed[] = [
  ["dengue-gis-mapping-2018", "Geographic Information System for Mapping Dengue Cases", "Computer Studies", "BS Information Technology", "Capstone Project",
    "geographic information system, dengue surveillance, public health", "Lyka Mae Cañizares, Arvin Tisoy, Jean Rose Abao", "Rodolfo Ibañez, MIT", 2018, "2026-07-14",
    "Aggregated dengue reports from the city health office were geocoded and displayed on an interactive map to show case clusters over time. Health office staff used the system to prioritize clean-up drives in high-incidence areas. Location details were generalized to protect patient privacy."],
  ["biomass-gasifier-cookstove-2016", "Design and Performance Testing of a Biomass Gasifier Cookstove", "Engineering", "BS Mechanical Engineering", "Design Project",
    "biomass gasifier, cookstove, thermal efficiency", "Kevin Lariosa, Ruel Panuncillon", "Engr. Victor Saldaña", 2016, "2026-07-14",
    "A natural-draft gasifier cookstove fueled with coconut shells and wood chips was designed and tested using the water boiling test protocol. The stove reached a thermal efficiency of 31 percent and produced visibly less smoke than a traditional three-stone fire. Recommendations include an improved fuel chamber door and heat-resistant handles."],
  ["multigrade-reading-interventions-2015", "Reading Interventions for Struggling Readers in Multigrade Classes", "Education", "Bachelor of Elementary Education", "Action Research",
    "reading intervention, multigrade classes, struggling readers", "Arlene Tumanda", "Leonora Basilan, EdD", 2015, "2026-07-14",
    "This action research documented a twelve-week reading intervention for struggling readers in two multigrade classrooms. Daily guided reading and peer tutoring improved oral reading fluency for most participants. The study describes practical scheduling strategies for teachers handling combined grade levels."],
  ["jeepney-tire-wear-2017", "Tire Wear Patterns of Public Utility Jeepneys in Western Leyte", "Industrial Technology", "BIT major in Automotive Technology", "Descriptive Research",
    "tire wear, public utility jeepneys, vehicle maintenance", "Ramil Oliverio, Ernesto Gabonada", "Fernando Pilapil, MAT", 2017, "2026-07-14",
    "Tread depth measurements were recorded for forty public utility jeepneys over six months together with route and maintenance information. Irregular wear was most associated with improper inflation and misalignment. The study proposes a simple monthly inspection checklist for operators and drivers."],
];

const toRecord = (historical: boolean) => ([id, title, department, program, category, keywords, authors, adviser, year, addedAt, abstract]: Seed, index: number): PublicResearchRecord => ({
  id, title, department, program, category, adviser, year, abstract, historical,
  keywords: keywords.split(", "),
  authors: authors.split(", "),
  addedAt,
  verificationCode: `EVSU-OC-${year}-${String((historical ? 900 : 100) + index + 1).padStart(4, "0")}`,
  // One historical record's verification was revoked after a citation discrepancy was reported.
  verificationStatus: id === "jeepney-tire-wear-2017" ? "Revoked" : "Verified",
  verifiedAt: historical ? "2026-07-20" : addedAt,
  // Approved, but only the abstract is public at the authors' request.
  status: id === "dengue-gis-mapping-2018" ? "Restricted" : "Public",
});

export const publicResearch: PublicResearchRecord[] = [...currentSeeds.map(toRecord(false)), ...historicalSeeds.map(toRecord(true))];

export const publicDepartments = ["Computer Studies", "Engineering", "Education", "Industrial Technology"];
