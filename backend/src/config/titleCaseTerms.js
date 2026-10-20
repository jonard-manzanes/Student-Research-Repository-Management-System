// Exception dictionary for deterministic research-title capitalization.
// Entries are matched case-insensitively and restored to the spelling written here.
// Add acronyms, project names, brands and technical terms as they are encountered.

// Lowercase inside a title unless first, last, or the first word after a colon/dash.
const MINOR_WORDS = [
  'a', 'an', 'the',
  'and', 'but', 'or', 'nor', 'so', 'yet',
  'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'onto', 'per', 'to', 'via', 'vs', 'with',
];

const TERMS = [
  // Acronyms
  'AI', 'API', 'AR', 'BSCS', 'BSIS', 'BSIT', 'CCTV', 'CNN', 'COVID', 'CRUD', 'CSS', 'DBMS', 'ERP', 'EVSU',
  'GIS', 'GPS', 'GUI', 'HTML', 'HTTP', 'ICT', 'IoT', 'JSON', 'LAN', 'LGU', 'LMS', 'LSTM', 'ML', 'NFC', 'NLP',
  'OCR', 'PDF', 'PHP', 'POS', 'QR', 'RFID', 'SMS', 'SQL', 'UI', 'URL', 'UX', 'VR', 'WAN', 'XML',
  // Philippine agencies and programs
  'CHED', 'DepEd', 'DILG', 'DOH', 'DOST', 'DSWD', 'PhilHealth', 'TESDA',
  // Technical terms and brands
  'Android', 'Arduino', 'ChatGPT', 'Django', 'Express.js', 'Facebook', 'Firebase', 'Flutter', 'GitHub',
  'iOS', 'iPhone', 'Java', 'JavaScript', 'jQuery', 'Kotlin', 'Laravel', 'MongoDB', 'MySQL', 'Next.js',
  'Node.js', 'NoSQL', 'OpenAI', 'PostgreSQL', 'Python', 'Raspberry Pi', 'React', 'React Native', 'SQLite',
  'Tailwind CSS', 'TensorFlow', 'TypeScript', 'Vue.js', 'Wi-Fi', 'WordPress', 'YouTube',
  // Project names
  'AutoAudit', 'ClassSync', 'MediRemind',
];

// Acronyms that are also common English words: applied only when the source writes them in uppercase.
const UPPERCASE_ONLY_TERMS = ['IT', 'REST'];

module.exports = { MINOR_WORDS, TERMS, UPPERCASE_ONLY_TERMS };
