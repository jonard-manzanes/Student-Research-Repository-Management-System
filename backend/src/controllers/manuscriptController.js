const manuscriptModel = require("../models/manuscriptModel");
const { uploadPdf, deletePdf } = require("../services/r2Service");
const { hashPdf, normalizeTitle } = require("../utils/manuscriptDuplicates");
const { randomUUID } = require("node:crypto");
const { formatPersonName } = require("../utils/personName");

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;

function parseKeywords(rawValue) {
  if (!rawValue) return [];

  if (Array.isArray(rawValue)) {
    return rawValue
      .map((entry) => String(entry || "").trim())
      .filter(Boolean);
  }

  if (typeof rawValue === "string") {
    try {
      const parsed = JSON.parse(rawValue);
      if (Array.isArray(parsed)) {
        return parsed
          .map((entry) => String(entry || "").trim())
          .filter(Boolean);
      }
    } catch {
      // fall through to comma-separated parsing
    }

    return rawValue
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  return [];
}

function parseIdList(rawValue) {
  if (!rawValue) return [];

  let parsedValue = rawValue;
  if (typeof rawValue === "string") {
    try {
      parsedValue = JSON.parse(rawValue);
    } catch {
      return null;
    }
  }

  if (!Array.isArray(parsedValue)) return null;
  const ids = parsedValue.map(Number);
  return ids.every((id) => Number.isSafeInteger(id) && id > 0) ? ids : null;
}

function parseId(rawValue) {
  const id = Number(rawValue);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function parseAuthors(rawValue) {
  if (!rawValue) return [];
  let parsed = rawValue;
  if (typeof rawValue === 'string') {
    try { parsed = JSON.parse(rawValue); } catch { return []; }
  }
  if (!Array.isArray(parsed)) return [];
  const authors = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string') continue;
    const name = formatPersonName(entry.name);
    if (!name || name.length > 255) continue;
    const userId = entry.userId == null ? null : parseId(entry.userId);
    if (entry.userId != null && !userId) continue;
    authors.push({ name, userId });
  }
  return authors;
}

async function getSubmissionOptions(req, res) {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }

  if (req.user.role !== "student") {
    return res.status(403).json({ success: false, message: "Only students can submit manuscripts" });
  }

  try {
    const options = await manuscriptModel.getSubmissionOptions(req.user.id);
    if (!options) {
      return res.status(403).json({ success: false, message: "An active student account is required." });
    }

    return res.json({ success: true, data: options });
  } catch (error) {
    console.error("Loading manuscript submission options failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load manuscript submission options.",
    });
  }
}

async function saveManuscript(req, res, status) {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }

  if (req.user.role !== "student") {
    return res.status(403).json({ success: false, message: "Only students can submit manuscripts" });
  }

  if (status === "submitted" && !req.file && !req.body.manuscriptId) {
    return res.status(400).json({ success: false, message: "Please attach a PDF manuscript." });
  }

  const title = String(req.body.title || "").trim();
  const abstract = String(req.body.abstract || "").trim();
  const keywords = parseKeywords(req.body.keywords);
  const authorIds = parseIdList(req.body.authorIds);
  const authors = parseAuthors(req.body.authors);
  const programId = parseId(req.body.programId);
  const departmentId = parseId(req.body.departmentId);
  const adviserId = parseId(req.body.adviserId);
  const manuscriptId = req.body.manuscriptId ? parseId(req.body.manuscriptId) : null;

  if (!title || title.length > 500 || !normalizeTitle(title)) {
    return res.status(400).json({ success: false, message: "Enter a manuscript title with letters or numbers, up to 500 characters." });
  }

  if (!authorIds || (status === "submitted" && authorIds.length === 0)) {
    return res.status(400).json({ success: false, message: "Select at least one student author." });
  }
  if (authorIds.length && authorIds[0] !== Number(req.user.id)) {
    return res.status(400).json({ success: false, message: "Author 1 must be the authenticated student." });
  }
  if (new Set(authorIds).size !== authorIds.length) {
    return res.status(400).json({ success: false, message: "Each student author may be selected only once." });
  }

  if (req.body.manuscriptId && !manuscriptId) {
    return res.status(400).json({ success: false, message: "Invalid draft identifier." });
  }

  if (req.file) {
    const fileName = String(req.file.originalname || "manuscript.pdf");
    if (!fileName.toLowerCase().endsWith(".pdf")) {
      return res.status(400).json({ success: false, message: "Only PDF files are allowed." });
    }

    if (req.file.size > MAX_FILE_SIZE_BYTES) {
      return res.status(400).json({ success: false, message: "PDF file must be 50 MB or smaller." });
    }

    if (!req.file.buffer || !Buffer.isBuffer(req.file.buffer) || req.file.buffer.subarray(0,5).toString() !== "%PDF-") {
      return res.status(400).json({ success: false, message: "The uploaded PDF could not be read." });
    }
  }

  let uploadedKey = null;
  try {
    if (status === 'submitted') {
      const assignment = await require('../services/adviserAssignmentService').status(req.user.id);
      if (!assignment.canSubmit) return res.status(409).json({ success: false, message: 'An approved research adviser assignment is required before submission.' });
    }
    let fileName = null;
    let fileUrl = null;
    const storeFile = req.file ? async () => {
      fileName = String(req.file.originalname || "manuscript.pdf");
      const objectKey = `students/${req.user.id}/manuscripts/${randomUUID()}.pdf`;
      uploadedKey = objectKey;
      fileUrl = await uploadPdf(req.file, objectKey);
      return {fileName, fileUrl};
    } : null;

    const savedManuscriptId = await manuscriptModel.saveManuscript({
      studentId: Number(req.user.id),
      title,
      abstract: abstract || null,
      keywords: keywords.length ? keywords.join(", ") : null,
      programId,
      departmentId,
      adviserId,
      authorIds,
      authors,
      fileName,
      fileUrl,
      manuscriptId,
      status,
      storeFile,
      documentHash: req.file ? hashPdf(req.file.buffer) : null,
      acknowledgePossibleDuplicate: req.body.acknowledgePossibleDuplicate === "true",
    });

    if (req.file || status === 'submitted') require('../services/grammarService').scheduleUpload(Number(req.user.id), savedManuscriptId, 1);
    if (status === 'submitted') require('../services/similarityService').scheduleUpload(Number(req.user.id), savedManuscriptId, 1);
    return res.status(manuscriptId ? 200 : 201).json({
      success: true,
      message: status === "draft" ? "Draft saved successfully." : "Manuscript submitted successfully.",
      data: {
        manuscriptId: savedManuscriptId,
        fileName,
        fileUrl,
      },
    });
  } catch (error) {
    if (uploadedKey && deletePdf) {
      try { await deletePdf(uploadedKey); } catch (cleanupError) { console.error('Cleaning up rejected manuscript upload failed:', cleanupError.code || 'storage error'); }
    }
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message, ...(error.code ? {code:error.code,title:error.title,accessMessage:error.accessMessage,existingManuscriptId:error.existingManuscriptId} : {}) });
    }

    console.error(status === "draft" ? "Saving manuscript draft failed:" : "Manuscript submission failed:", error);
    return res.status(500).json({
      success: false,
      message: status === "draft"
        ? "Unable to save draft at the moment. Please try again."
        : "Unable to submit manuscript at the moment. Please try again.",
    });
  }
}

async function createManuscript(req, res) {
  return saveManuscript(req, res, "submitted");
}

async function saveDraft(req, res) {
  return saveManuscript(req, res, "draft");
}

async function deleteDraft(req, res) {
  if (!req.user || req.user.role !== "student") {
    return res.status(403).json({ success: false, message: "Only students can remove drafts." });
  }
  const manuscriptId = parseId(req.params.id);
  if (!manuscriptId) {
    return res.status(400).json({ success: false, message: "Invalid draft identifier." });
  }
  try {
    const fileUrls = await manuscriptModel.deleteDraft({ studentId: Number(req.user.id), manuscriptId });
    const { getObjectKey } = require("../services/r2Service");
    for (const fileUrl of fileUrls) {
      // The record is gone either way; a leftover file must not fail the request.
      try { await deletePdf(getObjectKey(fileUrl)); }
      catch (cleanupError) { console.error("Removing deleted draft PDF failed:", cleanupError.code || "storage error"); }
    }
    return res.json({ success: true, message: "Draft removed." });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("Removing manuscript draft failed:", error);
    return res.status(500).json({ success: false, message: "Unable to remove the draft at the moment. Please try again." });
  }
}

module.exports = { getSubmissionOptions, createManuscript, saveDraft, deleteDraft };
