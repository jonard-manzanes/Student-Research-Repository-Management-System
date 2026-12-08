const { notModified } = require('../services/pdfPreviewCacheService');
const adviserAdviseeService = require("../services/adviserAdviseeService");
const adviserDashboardService = require("../services/adviserDashboardService");
const adviserReviewModel = require("../models/adviserReviewModel");

function parseManuscriptId(rawId) {
  const manuscriptId = Number(rawId);
  return Number.isSafeInteger(manuscriptId) && manuscriptId > 0 ? manuscriptId : null;
}

function requireAdviser(req, res) {
  if (req.user?.role === "adviser" && req.user.id) return true;
  res.status(403).json({ success: false, message: "Adviser access is required." });
  return false;
}

async function getAdvisees(req, res, next) {
  if (!requireAdviser(req, res)) return;
  try {
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({ success: true, data: await adviserAdviseeService.list(req.user.id) });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}

async function getDashboard(req, res, next) {
  if (!requireAdviser(req, res)) return;
  try {
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({ success: true, data: await adviserDashboardService.dashboard(req.user.id) });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}

async function listManuscripts(req, res) {
  if (!requireAdviser(req, res)) return;

  try {
    const manuscripts = await adviserReviewModel.listForAdviser(req.user.id);
    return res.json({ success: true, data: manuscripts });
  } catch (error) {
    console.error("Loading adviser manuscripts failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load manuscripts for adviser review.",
    });
  }
}

async function getManuscript(req, res) {
  if (!requireAdviser(req, res)) return;
  const manuscriptId = parseManuscriptId(req.params.id);
  if (!manuscriptId) {
    return res.status(400).json({ success: false, message: "Invalid manuscript identifier." });
  }

  try {
    const manuscript = await adviserReviewModel.getReviewableManuscript(req.user.id, manuscriptId);
    if (!manuscript) {
      return res.status(404).json({ success: false, message: "Reviewable manuscript not found." });
    }
    return res.json({ success: true, data: manuscript });
  } catch (error) {
    console.error("Loading adviser manuscript detail failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load manuscript details.",
    });
  }
}

async function getManuscriptPdf(req, res) {
  if (!requireAdviser(req, res)) return;
  const manuscriptId = parseManuscriptId(req.params.id);
  if (!manuscriptId) {
    return res.status(400).json({ success: false, message: "Invalid manuscript identifier." });
  }

  try {
    const rawVersionId = req.query.versionId;
    const versionId = rawVersionId === undefined ? null : Number(rawVersionId);
    if (versionId !== null && (!Number.isSafeInteger(versionId) || versionId <= 0)) {
      return res.status(400).json({ success: false, message: "Invalid manuscript version." });
    }
    let version = versionId === null
      ? await adviserReviewModel.getCurrentPdf(req.user.id, manuscriptId)
      : await adviserReviewModel.getPdfVersion(req.user.id, manuscriptId, versionId);
    if (!version) {
      return res.status(404).json({ success: false, message: "Manuscript PDF not found." });
    }

    version = await require('../services/approvedPdfService').select(version);
    if (notModified(req, res, version)) return;
    const object = await require('../services/approvedPdfService').open(version);
    if (!object.Body) {
      return res.status(404).json({ success: false, message: "Current manuscript PDF is unavailable." });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(version.file_name)}`);
    res.setHeader("Cache-Control", "private, no-store");
    object.Body.on("error", (error) => {
      console.error("Streaming adviser manuscript PDF failed:", error);
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy(error);
      }
    });
    return object.Body.pipe(res);
  } catch (error) {
    console.error("Loading adviser manuscript PDF failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load the manuscript PDF.",
    });
  }
}

async function approveManuscript(req, res) {
  if (req.body?.remarks !== undefined && typeof req.body.remarks !== "string") {
    return res.status(400).json({ success: false, message: "Approval remarks must be text." });
  }
  const remarks = req.body?.remarks?.trim() || "";
  if (remarks.length > 10000) {
    return res.status(400).json({ success: false, message: "Approval remarks must be 10000 characters or fewer." });
  }
  return applyDecision(req, res, "approved", remarks);
}

async function requestRevision(req, res) {
  const remarks = typeof req.body?.remarks === "string" ? req.body.remarks.trim() : "";
  const dueDate = typeof req.body?.dueDate === "string" ? req.body.dueDate : "";
  if (!remarks) {
    return res.status(400).json({ success: false, message: "Revision remarks are required." });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return res.status(400).json({ success: false, message: "A valid revision due date is required." });
  }

  const parsedDate = new Date(`${dueDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dueDate) {
    return res.status(400).json({ success: false, message: "Enter a valid revision due date." });
  }
  if (dueDate < require("../utils/revisionDeadline").todayInManila()) {
    return res.status(400).json({ success: false, message: "The revision due date cannot be in the past." });
  }

  return applyDecision(req, res, "revision_required", remarks, dueDate);
}

async function applyDecision(req, res, decision, remarks, dueDate = null) {
  if (!requireAdviser(req, res)) return;
  const manuscriptId = parseManuscriptId(req.params.id);
  if (!manuscriptId) {
    return res.status(400).json({ success: false, message: "Invalid manuscript identifier." });
  }

  try {
    await adviserReviewModel.applyReviewDecision({
      adviserId: req.user.id,
      manuscriptId,
      decision,
      remarks,
      dueDate,
    });
    return res.json({
      success: true,
      message: decision === "approved"
        ? "Manuscript approved and forwarded to the department head."
        : "Revision request sent to the student.",
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error("Applying adviser manuscript decision failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save the adviser review decision.",
    });
  }
}

module.exports = {
  getAdvisees,
  getDashboard,
  listManuscripts,
  getManuscript,
  getManuscriptPdf,
  approveManuscript,
  requestRevision,
};
