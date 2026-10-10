import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../../hooks/useAuth";
import { Button, Card, Modal } from "../../components/ui";
import {
  getManuscriptSubmissionOptions,
  getStudentManuscript,
  saveManuscriptDraft,
  submitManuscript,
} from "../../services/manuscriptService";
import type { SubmissionOptions } from "../../types/manuscript";

type Author = {
  id: number;
  userId: string;
};

type FormErrors = Partial<
  Record<"pdf" | "title" | "authors" | "program" | "department" | "adviser" | "options", string>
>;

type Notice = {
  kind: "success" | "error";
  message: string;
};

const MAX_PDF_FILE_SIZE = 20 * 1024 * 1024;

function formatFileSize(size: number) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Submit_Manuscript() {
  const { token, user } = useAuth();
  const authenticatedStudentId = user?.id;
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDraftId = searchParams.get("draft");
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [loadedDraftId, setLoadedDraftId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [authors, setAuthors] = useState<Author[]>(user ? [{ id: 1, userId: String(user.id) }] : []);
  const [nextAuthorId, setNextAuthorId] = useState(2);
  const [title, setTitle] = useState("");
  const [program, setProgram] = useState("");
  const [department, setDepartment] = useState("");
  const [adviser, setAdviser] = useState("");
  const [submissionOptions, setSubmissionOptions] = useState<SubmissionOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [researchType, setResearchType] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [draftId, setDraftId] = useState<number | null>(null);
  const isLoadingOptions = Boolean(token) && (!submissionOptions || loadedDraftId !== requestedDraftId) && !optionsError;
  const availablePrograms = submissionOptions?.programs.filter(
    (option) => option.department_id === Number(department),
  ) ?? [];
  const availableAdvisers = submissionOptions?.advisers.filter(
    (option) => Boolean(submissionOptions.student.department_id) && option.department_id === submissionOptions.student.department_id,
  ) ?? [];
  const studentName = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim()
    || submissionOptions?.students.filter(student => student.id === submissionOptions.student.id).map(student => `${student.first_name} ${student.last_name}`).join("")
    || "Name not available";

  useEffect(() => {
    let isCurrent = true;

    if (!token) return;

    Promise.resolve().then(() => {
      if (!isCurrent) return null;
      setOptionsError("");
      setSubmissionOptions(null);
      setFile(null);
      return getManuscriptSubmissionOptions(token);
    })
      .then(async (options) => {
        if (!options || !isCurrent) return;
        if (authenticatedStudentId && options.student.id !== authenticatedStudentId) throw new Error("The loaded student account does not match your session.");
        const draft = requestedDraftId ? await getStudentManuscript(token, requestedDraftId) : null;
        if (!isCurrent) return;
        if (draft && !draft.permissions.canEditDraft) throw new Error("This draft is not editable by your account.");
        setSubmissionOptions(options);
        setOptionsError("");
        setDepartment(String(draft?.department_id ?? options.student.department_id ?? ""));
        setProgram(String(draft?.program_id ?? options.student.program_id ?? ""));
        setAdviser(draft?.adviser_id ? String(draft.adviser_id) : "");
        const authorIds = [...new Set([options.student.id, ...(draft?.members.map(member => member.id) ?? [])])];
        setAuthors(authorIds.map((id, index) => ({ id: index + 1, userId: String(id) })));
        setNextAuthorId(authorIds.length + 1);
        setDraftId(draft?.id ?? null);
        setTitle(draft?.title ?? "");
        setAbstractText(draft?.abstract ?? "");
        setKeywords(draft?.keywords?.split(",").map(keyword => keyword.trim()).filter(Boolean) ?? []);
        setSavedFileName(draft?.file_name ?? null);
        setLoadedDraftId(requestedDraftId);
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setOptionsError(error instanceof Error ? error.message : "Unable to load database options.");
      });

    return () => {
      isCurrent = false;
    };
  }, [token, requestedDraftId, authenticatedStudentId]);

  function clearForm() {
    setSavedFileName(null);
    if (requestedDraftId) setSearchParams({}, { replace: true });
    setFile(null);
    setAuthors(
      submissionOptions ? [{ id: 1, userId: String(submissionOptions.student.id) }] : [],
    );
    setNextAuthorId(2);
    setTitle("");
    setProgram("");
    setDepartment("");
    setAdviser("");
    setKeywords([]);
    setKeywordInput("");
    setAbstractText("");
    setResearchType("");
    setAcademicYear("");
    setErrors({});
    setUploadProgress(0);
    setDraftId(null);
  }

  function selectPdf(selectedFile: File) {
    const isPdf =
      selectedFile.name.toLowerCase().endsWith(".pdf") &&
      (!selectedFile.type || selectedFile.type === "application/pdf");

    if (!isPdf) {
      setErrors((current) => ({ ...current, pdf: "Please choose a PDF file." }));
      return;
    }

    if (selectedFile.size > MAX_PDF_FILE_SIZE) {
      setErrors((current) => ({ ...current, pdf: "The PDF must be 20 MB or smaller." }));
      return;
    }

    setFile(selectedFile);
    setUploadProgress(0);
    setErrors((current) => ({ ...current, pdf: undefined }));
    setNotice(null);
    setSubmitted(false);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.currentTarget.files?.[0];
    if (selectedFile) selectPdf(selectedFile);
    event.currentTarget.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const selectedFile = event.dataTransfer.files[0];
    if (selectedFile) selectPdf(selectedFile);
  }

  function addAuthor() {
    setAuthors((current) => [...current, { id: nextAuthorId, userId: "" }]);
    setNextAuthorId((current) => current + 1);
    setErrors((current) => ({ ...current, authors: undefined }));
  }

  function updateAuthor(id: number, userId: string) {
    if (id === authors[0]?.id || (userId && authors.some(author => author.id !== id && author.userId === userId))) return;
    setAuthors((current) =>
      current.map((author) => (author.id === id ? { ...author, userId } : author)),
    );
    setErrors((current) => ({ ...current, authors: undefined }));
    setNotice(null);
    setSubmitted(false);
  }

  function addKeyword() {
    const value = keywordInput.trim();
    if (!value || keywords.some((keyword) => keyword.toLowerCase() === value.toLowerCase())) {
      return;
    }
    setKeywords((current) => [...current, value]);
    setKeywordInput("");
  }

  function validateForm() {
    const nextErrors: FormErrors = {};
    if (!file && !savedFileName) nextErrors.pdf = "Please attach the manuscript PDF.";
    if (!title.trim()) nextErrors.title = "Enter a title for your manuscript.";
    if (authors.length === 0 || authors.some((author) => !author.userId)) {
      nextErrors.authors = "Select at least one author for the manuscript.";
    }
    if (!department) nextErrors.department = "Select a department.";
    if (!program) nextErrors.program = "Select a program.";
    if (!adviser) nextErrors.adviser = "Select an adviser.";
    if (!submissionOptions) nextErrors.options = "Database options are not available.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    if (validateForm()) setConfirmOpen(true);
  }

  async function saveDraft() {
    setNotice(null);
    setErrors((current) => ({ ...current, title: undefined, options: undefined }));

    if (!token) {
      setNotice({ kind: "error", message: "Your session is no longer active. Please sign in again." });
      return;
    }
    if (!title.trim()) {
      setErrors((current) => ({ ...current, title: "Enter a title before saving your draft." }));
      return;
    }
    if (!submissionOptions) {
      setNotice({ kind: "error", message: "Submission options are not available. Please try again." });
      return;
    }
    if (Boolean(program) !== Boolean(department)) {
      setNotice({
        kind: "error",
        message: "Select both a department and program, or leave both unselected, before saving.",
      });
      return;
    }

    setIsSaving(true);
    setUploadProgress(0);
    try {
      const result = await saveManuscriptDraft(
        {
          manuscriptId: draftId ?? undefined,
          title,
          abstract: abstractText,
          keywords,
          authorIds: authors
            .map((author) => Number(author.userId))
            .filter((id) => Number.isSafeInteger(id) && id > 0),
          programId: program ? Number(program) : undefined,
          departmentId: department ? Number(department) : undefined,
          adviserId: adviser ? Number(adviser) : undefined,
          pdf: file ?? undefined,
        },
        token,
        (percent) => setUploadProgress(percent),
      );
      clearForm();
      setSubmitted(false);
      setNotice({ kind: "success", message: result.message || "Draft saved successfully." });
    } catch (error) {
      setNotice({
        kind: "error",
        message: error instanceof Error ? error.message : "Unable to save draft.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmSubmission() {
    if (!file) {
      setErrors((current) => ({ ...current, pdf: "Please attach the manuscript PDF." }));
      return;
    }

    if (!token) {
      setNotice({ kind: "error", message: "Your session is no longer active. Please sign in again." });
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setNotice(null);

    try {
      await submitManuscript(
        {
          title,
          abstract: abstractText,
          keywords,
          authorIds: authors.map((author) => Number(author.userId)),
          programId: Number(program),
          departmentId: Number(department),
          adviserId: Number(adviser),
          manuscriptId: draftId ?? undefined,
          pdf: file ?? undefined,
        },
        token,
        (percent) => setUploadProgress(percent),
      );

      setConfirmOpen(false);
      clearForm();
      setSubmitted(true);
      window.setTimeout(() => setSubmitted(false), 5000);
      setNotice(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to submit manuscript.";
      setNotice({ kind: "error", message });
      setErrors((current) => ({ ...current, pdf: message }));
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateField<K extends "title" | "program" | "department" | "adviser">(
    field: K,
    value: string,
  ) {
    if (field === "title") setTitle(value);
    if (field === "program") {
      setProgram(value);
    }
    if (field === "department") {
      setDepartment(value);
      setProgram("");
      setAdviser("");
      setErrors((current) => ({ ...current, program: undefined, adviser: undefined }));
    }
    if (field === "adviser") setAdviser(value);
    setErrors((current) => ({ ...current, [field]: undefined }));
    setNotice(null);
    setSubmitted(false);
  }

  return (
    <div className="submit-page">
      {notice && (
        <div
          className={`submit-notice submit-notice-${notice.kind}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          <span className="submit-notice-mark" aria-hidden="true">
            {notice.kind === "success" ? "✓" : "!"}
          </span>
          {notice.message}
        </div>
      )}

      {submitted && (
        <div className="submit-complete" role="status">
          <span className="submit-complete-mark" aria-hidden="true">✓</span>
          <div>
            <strong>Manuscript submitted successfully.</strong>
            <p>Your manuscript is now pending Adviser review.</p>
          </div>
        </div>
      )}

      {(optionsError || !token) && (
        <div className="submit-notice submit-notice-error" role="alert">
          <span className="submit-notice-mark" aria-hidden="true">!</span>
          {optionsError || "Your session is no longer active. Please sign in again."}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <fieldset className="submit-form" disabled={isLoadingOptions || Boolean(optionsError) || !token}>
        <Card className="submit-section submit-upload-section">
          <div className="submit-section-heading">
            <div>
              <span className="submit-section-step">01</span>
              <div>
                <h2>Manuscript PDF <span className="required-mark">*</span></h2>
                <p>Upload the PDF version of your research manuscript.</p>
              </div>
            </div>
          </div>

          {savedFileName && !file && <p className="submit-field-hint">Saved PDF: {savedFileName}. This file will be retained unless you attach a replacement.</p>}
          {file ? (
            <div className="selected-file">
              <span className="selected-file-icon" aria-hidden="true">PDF</span>
              <div className="selected-file-details">
                <strong>{file.name}</strong>
                <span>{formatFileSize(file.size)} · PDF document</span>
              </div>
              <Button
                type="button"
                variant="quiet"
                size="sm"
                className="remove-file-button"
                disabled={isSaving || isSubmitting}
                onClick={() => {
                  setFile(null);
                  setUploadProgress(0);
                  setErrors((current) => ({ ...current, pdf: undefined }));
                  setNotice(null);
                  setSubmitted(false);
                }}
              >
                Remove
              </Button>
              {(isSubmitting || isSaving) && (
                <div className="upload-progress">
                  <div className="upload-progress-label">
                    <span>{isSaving ? "Saving draft" : "Uploading PDF"}</span>
                    <strong>{uploadProgress}%</strong>
                  </div>
                  <div
                    className="upload-progress-track"
                    role="progressbar"
                    aria-label={isSaving ? "Saving manuscript draft" : "Uploading manuscript PDF"}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={uploadProgress}
                  >
                    <div
                      className="upload-progress-value"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              className={`pdf-dropzone${isDragging ? " pdf-dropzone-active" : ""}${errors.pdf ? " pdf-dropzone-error" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <span className="pdf-dropzone-icon" aria-hidden="true">PDF</span>
              <strong>Upload your manuscript</strong>
              <p>Drag and drop your PDF here, or</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose PDF
              </Button>
              <span className="pdf-file-hint">PDF files only</span>
              <input
                ref={fileInputRef}
                className="visually-hidden-file-input"
                type="file"
                accept="application/pdf,.pdf"
                aria-label="Choose manuscript PDF"
                tabIndex={-1}
                onChange={handleFileChange}
              />
            </div>
          )}
          {errors.pdf && <p className="submit-field-error" role="alert">{errors.pdf}</p>}
        </Card>

        <Card className="submit-section">
          <div className="submit-section-heading">
            <div>
              <span className="submit-section-step">02</span>
              <div>
                <h2>Manuscript Information</h2>
                <p>Provide the title and academic details for your research.</p>
              </div>
            </div>
          </div>

          <div className="submit-fields-grid">
            <div className="submit-field submit-field-full">
              <label htmlFor="manuscript-title">Manuscript title <span className="required-mark">*</span></label>
              <input
                id="manuscript-title"
                type="text"
                value={title}
                placeholder="Enter the full title of your research"
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "manuscript-title-error" : undefined}
                onChange={(event) => updateField("title", event.target.value)}
              />
              {errors.title && <p id="manuscript-title-error" className="submit-field-error">{errors.title}</p>}
            </div>

            <div className="submit-field submit-field-full">
              <div className="submit-label-row">
                <label>Authors <span className="required-mark">*</span></label>
                <span className="submit-field-hint">Select the students who authored this manuscript.</span>
              </div>
              <div className="author-list">
                {authors.map((author, index) => (
                  <div className="author-row" key={author.id}>
                    <label className="visually-hidden" htmlFor={`author-${author.id}`}>
                      Author {index + 1} name
                    </label>
                    {index === 0 ? <input id={`author-${author.id}`} value={studentName} readOnly aria-label="Author 1 name" /> : <select
                      id={`author-${author.id}`}
                      value={author.userId}
                      aria-invalid={Boolean(errors.authors && !author.userId)}
                      disabled={isLoadingOptions || !submissionOptions}
                      onChange={(event) => updateAuthor(author.id, event.target.value)}
                    >
                      <option value="">Select student author</option>
                      {submissionOptions?.students.map((student) => {
                        const alreadySelected = authors.some(
                          (selected) => selected.id !== author.id && selected.userId === String(student.id),
                        );
                        return (
                          <option
                            key={student.id}
                            value={student.id}
                            disabled={alreadySelected}
                          >
                            {student.first_name} {student.last_name}
                            {student.id === submissionOptions.student.id ? " (You)" : ""}
                          </option>
                        );
                      })}
                    </select>}
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      className="remove-author-button"
                      aria-label={`Remove author ${index + 1}`}
                      disabled={index === 0 || Number(author.userId) === submissionOptions?.student.id}
                      onClick={() => {
                        if (index === 0) return;
                        setAuthors((current) => current.filter((item) => item.id !== author.id));
                        setErrors((current) => ({ ...current, authors: undefined }));
                        setNotice(null);
                        setSubmitted(false);
                      }}
                    >
                      ×
                    </Button>
                  </div>
                ))}
              </div>
              {errors.authors && <p className="submit-field-error">{errors.authors}</p>}
              <Button
                type="button"
                variant="quiet"
                size="sm"
                className="add-author-button"
                disabled={isLoadingOptions || !submissionOptions}
                onClick={addAuthor}
              >
                <span aria-hidden="true">+</span> Add Author
              </Button>
            </div>

            <div className="submit-field">
              <label htmlFor="manuscript-program">Program <span className="required-mark">*</span></label>
              <select
                id="manuscript-program"
                value={program}
                aria-invalid={Boolean(errors.program)}
                disabled={isLoadingOptions || !department || !submissionOptions}
                onChange={(event) => updateField("program", event.target.value)}
              >
                <option value="">{isLoadingOptions ? "Loading programs..." : "Select Program"}</option>
                {availablePrograms.map((option) => (
                  <option key={option.id} value={option.id}>{option.code} — {option.name}</option>
                ))}
              </select>
              {errors.program && <p className="submit-field-error">{errors.program}</p>}
            </div>

            <div className="submit-field">
              <label htmlFor="manuscript-department">Department <span className="required-mark">*</span></label>
              <select
                id="manuscript-department"
                value={department}
                aria-invalid={Boolean(errors.department)}
                disabled={isLoadingOptions || !submissionOptions}
                onChange={(event) => updateField("department", event.target.value)}
              >
                <option value="">{isLoadingOptions ? "Loading departments..." : "Select Department"}</option>
                {submissionOptions?.departments.map((option) => (
                  <option key={option.id} value={option.id}>{option.name}</option>
                ))}
              </select>
              {errors.department && <p className="submit-field-error">{errors.department}</p>}
            </div>

            <div className="submit-field submit-field-full">
              <label htmlFor="manuscript-adviser">Adviser <span className="required-mark">*</span></label>
              <select
                id="manuscript-adviser"
                value={adviser}
                aria-invalid={Boolean(errors.adviser)}
                disabled={isLoadingOptions || !submissionOptions?.student.department_id || availableAdvisers.length === 0}
                onChange={(event) => updateField("adviser", event.target.value)}
              >
                <option value="">
                  {isLoadingOptions
                    ? "Loading advisers..."
                    : !submissionOptions?.student.department_id
                      ? "Your department is not available. Contact your department."
                    : availableAdvisers.length
                      ? "Select Adviser"
                      : "No advisers available in your department."}
                </option>
                {availableAdvisers.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.first_name} {option.last_name}
                  </option>
                ))}
              </select>
              {errors.adviser && <p className="submit-field-error">{errors.adviser}</p>}
            </div>
          </div>
        </Card>

        <Card className="submit-section">
          <div className="submit-section-heading">
            <div>
              <span className="submit-section-step">03</span>
              <div>
                <h2>Research Information</h2>
                <p>Add keywords and optional context to help describe your work.</p>
              </div>
            </div>
          </div>

          <div className="submit-fields-grid">
            <div className="submit-field submit-field-full">
              <label htmlFor="keyword-input">Keywords</label>
              {keywords.length > 0 && (
                <div className="keyword-list" aria-label="Added keywords">
                  {keywords.map((keyword) => (
                    <span className="keyword-chip" key={keyword}>
                      {keyword}
                      <button
                        type="button"
                        aria-label={`Remove keyword ${keyword}`}
                        onClick={() => setKeywords((current) => current.filter((item) => item !== keyword))}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="keyword-entry">
                <input
                  id="keyword-input"
                  type="text"
                  value={keywordInput}
                  placeholder="Enter a keyword..."
                  onChange={(event) => setKeywordInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addKeyword();
                    }
                  }}
                />
                <Button type="button" variant="secondary" size="sm" onClick={addKeyword}>Add</Button>
              </div>
              <span className="submit-field-hint">Press Enter or choose Add to create a keyword.</span>
            </div>

            <div className="submit-field submit-field-full">
              <label htmlFor="manuscript-abstract">Abstract <span className="optional-mark">Optional</span></label>
              <textarea
                id="manuscript-abstract"
                value={abstractText}
                rows={5}
                placeholder="Briefly summarize the purpose, methods, and findings of your research."
                onChange={(event) => setAbstractText(event.target.value)}
              />
            </div>

            <div className="submit-field">
              <label htmlFor="research-type">Research type <span className="optional-mark">Optional</span></label>
              <select
                id="research-type"
                value={researchType}
                onChange={(event) => setResearchType(event.target.value)}
              >
                <option value="">Select research type</option>
                <option>Applied Research</option>
                <option>Basic Research</option>
                <option>Developmental Research</option>
                <option>Capstone Project</option>
              </select>
            </div>

            <div className="submit-field">
              <label htmlFor="academic-year">Academic year <span className="optional-mark">Optional</span></label>
              <select
                id="academic-year"
                value={academicYear}
                onChange={(event) => setAcademicYear(event.target.value)}
              >
                <option value="">Select academic year</option>
                <option>2025–2026</option>
                <option>2026–2027</option>
                <option>2027–2028</option>
              </select>
            </div>
          </div>
        </Card>

        <div className="submit-actions">
          <p>Your information stays on this page until you submit.</p>
          <div>
            <Button
              type="button"
              variant="secondary"
              disabled={isSaving || isSubmitting}
              onClick={saveDraft}
            >
              {isSaving ? "Saving draft..." : "Save as Draft"}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSaving || isSubmitting || submitted}
            >
              {isSubmitting ? "Submitting..." : submitted ? "Submitted" : "Submit Manuscript"}
            </Button>
          </div>
        </div>
        </fieldset>
      </form>

      <Modal
        title="Submit Manuscript?"
        open={confirmOpen}
        onClose={() => !isSubmitting && setConfirmOpen(false)}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isSubmitting}
              onClick={confirmSubmission}
            >
              {isSubmitting ? "Submitting..." : "Submit"}
            </Button>
          </>
        }
      >
        <p>Are you sure you want to submit this manuscript for Adviser review?</p>
      </Modal>
    </div>
  );
}
