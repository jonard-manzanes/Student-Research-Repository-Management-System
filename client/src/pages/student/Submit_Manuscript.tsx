import { NotificationMessage } from "../../components/Notifications";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../../hooks/useAuth";
import { Button, Card, ErrorState, Modal } from "../../components/ui";
import {
  getManuscriptSubmissionOptions,
  getStudentManuscript,
  saveManuscriptDraft,
  submitManuscript,
  ManuscriptDuplicateError,
  extractManuscriptMetadata,
} from "../../services/manuscriptService";
import type { DuplicateSubmissionFeedback, SubmissionOptions } from "../../types/manuscript";
import { useAdviserAssignment } from '../../hooks/useAdviserAssignment';
import { StudentAdviserPanel } from '../../components/student/StudentAdviser';
import "./submit-manuscript.css";
import { KeywordSuggestions } from '../../components/student/KeywordSuggestions';
import { DuplicateManuscriptModal } from '../../components/student/DuplicateManuscriptModal';
import { mergeResearchKeywords } from '../../utils/researchKeywords';

type Author = {
  id: number;
  userId: string;
};

type FormErrors = Partial<
  Record<"pdf" | "title" | "authors" | "adviser" | "options", string>
>;

type Notice = {
  kind: "success" | "error";
  message: string;
};

const MAX_PDF_FILE_SIZE = 50 * 1024 * 1024;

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
  const [submissionOptions, setSubmissionOptions] = useState<SubmissionOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const metadataEdited = useRef({ title: false, abstract: false });
  const previousExtraction = useRef({ title: '', abstract: '' });
  const [extractionMessage, setExtractionMessage] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [researchType, setResearchType] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [duplicate, setDuplicate] = useState<DuplicateSubmissionFeedback | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [draftId, setDraftId] = useState<number | null>(null);
  const [joinOpen, setJoinOpen] = useState(false);
  const [keywordContext, setKeywordContext] = useState(0);
  const adviserResource = useAdviserAssignment();
  const assignmentStatus = adviserResource.data || submissionOptions?.adviserAssignment;
  const canSubmitAssignment = Boolean(assignmentStatus?.canSubmit && !adviserResource.error);
  const adviser = canSubmitAssignment && assignmentStatus?.assignment ? String(assignmentStatus.assignment.adviser_id) : '';
  const isLoadingOptions = Boolean(token) && (!submissionOptions || loadedDraftId !== requestedDraftId) && !optionsError;
  const program = String(submissionOptions?.student.program_id ?? "");
  const department = String(submissionOptions?.student.department_id ?? "");
  const studentProgram = submissionOptions?.programs.find(option => option.id === Number(program));
  const studentDepartment = submissionOptions?.departments.find(option => option.id === Number(department));
  const academicProfileError = submissionOptions && (!studentProgram || !studentDepartment || studentProgram.department_id !== studentDepartment.id)
    ? "Your program or department is missing or incorrectly assigned. Contact the administrator to update your academic profile before submitting."
    : "";
  const studentName = [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim()
    || submissionOptions?.students.filter(student => student.id === submissionOptions.student.id).map(student => `${student.first_name} ${student.last_name}`).join("")
    || "Name not available";

  useEffect(() => {
    if (!file || !token) return;
    const controller = new AbortController();
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setIsExtracting(true);
      setExtractionMessage('');
      try {
        const result = await extractManuscriptMetadata(file, token, controller.signal);
        if (!active) return;
        const previous = previousExtraction.current;
        if (result.title && !metadataEdited.current.title) setTitle(current => !current || current === previous.title ? result.title! : current);
        if (result.abstract && !metadataEdited.current.abstract) setAbstractText(current => !current || current === previous.abstract ? result.abstract! : current);
        previousExtraction.current = { title: result.title || '', abstract: result.abstract || '' };
        const detected = [result.title ? `Title detected on PDF page ${result.titlePage}` : '',
          result.abstract ? `Original abstract detected on PDF page ${result.abstractPage}` : ''].filter(Boolean).join('. ');
        setExtractionMessage([detected, ...result.warnings, 'Review the fields before saving or submitting.'].filter(Boolean).join(' '));
      } catch {
        if (active) setExtractionMessage('PDF extraction is unavailable. Enter the title and original abstract manually.');
      } finally { if (active) setIsExtracting(false); }
    });
    return () => { active = false; controller.abort(); };
  }, [file, token]);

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
        setKeywordContext(current => current + 1);
        setOptionsError("");
        const authorIds = [...new Set([options.student.id, ...(draft?.members.map(member => member.id) ?? [])])];
        setAuthors(authorIds.map((id, index) => ({ id: index + 1, userId: String(id) })));
        setNextAuthorId(authorIds.length + 1);
        setDraftId(draft?.id ?? null);
        setTitle(draft?.title ?? "");
        setAbstractText(draft?.abstract ?? "");
        metadataEdited.current = { title: Boolean(draft?.title), abstract: Boolean(draft?.abstract) };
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
    metadataEdited.current = { title: false, abstract: false };
    previousExtraction.current = { title: '', abstract: '' };
    setExtractionMessage('');
    setIsExtracting(false);
    setKeywordContext(current => current + 1);
    setSavedFileName(null);
    if (requestedDraftId) setSearchParams({}, { replace: true });
    setFile(null);
    setAuthors(
      submissionOptions ? [{ id: 1, userId: String(submissionOptions.student.id) }] : [],
    );
    setNextAuthorId(2);
    setTitle("");
    setKeywords([]);
    setKeywordInput("");
    setAbstractText("");
    setResearchType("");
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
      setErrors((current) => ({ ...current, pdf: "The PDF must be 50 MB or smaller." }));
      return;
    }

    setFile(selectedFile);
    setExtractionMessage('');
    setKeywordContext(current => current + 1);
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
    setKeywords((current) => mergeResearchKeywords(current, [value]));
    setKeywordInput("");
  }

  function validateForm() {
    const nextErrors: FormErrors = {};
    if (!file && !savedFileName) nextErrors.pdf = "Please attach the manuscript PDF.";
    if (!title.trim()) nextErrors.title = "Enter a title for your manuscript.";
    if (authors.length === 0 || authors.some((author) => !author.userId)) {
      nextErrors.authors = "Select at least one author for the manuscript.";
    }
    if (academicProfileError) nextErrors.options = academicProfileError;
    if (!canSubmitAssignment) nextErrors.adviser = 'An approved research adviser assignment is required before submission.';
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
    if (academicProfileError) {
      setNotice({ kind: "error", message: academicProfileError });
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

  async function confirmSubmission(acknowledged = false) {
    if (!validateForm()) return;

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
          acknowledgePossibleDuplicate: acknowledged,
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
      setDuplicate(null);
      clearForm();
      setSubmitted(true);
      setNotice({ kind: "success", message: "Manuscript submitted successfully. Your manuscript is now pending Adviser review." });
    } catch (error) {
      if (error instanceof ManuscriptDuplicateError) {
        setConfirmOpen(false);
        setDuplicate(error.details);
        return;
      }
      const message = error instanceof Error ? error.message : "Unable to submit manuscript.";
      setDuplicate(null);
      setNotice({ kind: "error", message });
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateField<K extends "title">(
    field: K,
    value: string,
  ) {
    if (field === "title") setTitle(value);
    setErrors((current) => ({ ...current, [field]: undefined }));
    setNotice(null);
    setSubmitted(false);
  }

  return (
    <div className="submit-page">
      {notice && <NotificationMessage kind={notice.kind} message={notice.message} onDismiss={() => { setNotice(null); setSubmitted(false); }} />}

      {(optionsError || !token) && <ErrorState title="Submission unavailable" description={optionsError || "Your session is no longer active. Please sign in again."} />}

      <form onSubmit={handleSubmit} noValidate>
        <fieldset className="submit-form" disabled={isLoadingOptions || Boolean(optionsError) || !token}>
        <Card className="submit-form-panel">
        <section className="submit-form-section" aria-labelledby="submit-pdf-heading">
          <div className="submit-section-heading">
            <h2 id="submit-pdf-heading">Manuscript PDF <span className="required-mark">*</span></h2>
            <p>PDF only, up to 50 MB.</p>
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
                  setKeywordContext(current => current + 1);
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
              <strong>Drag and drop your manuscript PDF here</strong>
              <p>or</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose PDF
              </Button>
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
          {(file && (isExtracting || extractionMessage)) && <p className="submit-field-hint" role="status" aria-live="polite" aria-busy={isExtracting}>
            {isExtracting ? 'Extracting research title and original abstract from PDF…' : extractionMessage}
          </p>}
          {errors.pdf && <p className="submit-field-error" role="alert">{errors.pdf}</p>}
        </section>

        <section className="submit-form-section" aria-labelledby="submit-information-heading">
          <div className="submit-section-heading">
            <h2 id="submit-information-heading">Manuscript Information</h2>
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
                onChange={(event) => { metadataEdited.current.title = true; updateField("title", event.target.value); }}
              />
              {errors.title && <p id="manuscript-title-error" className="submit-field-error">{errors.title}</p>}
            </div>

            <div className="submit-field submit-field-full submit-authors-field">
              <div className="submit-label-row">
                <span className="submit-academic-label">Authors <span className="required-mark">*</span></span>
                <span className="submit-field-hint">You are the primary author.</span>
              </div>
              <div className="author-list">
                {authors.map((author, index) => (
                  <div className="author-row" key={author.id}>
                    <label className="author-role" htmlFor={`author-${author.id}`}>
                      {`Author ${index + 1}`}
                    </label>
                    {index === 0 ? <input id={`author-${author.id}`} value={studentName} readOnly /> : <select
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

            <div className="submit-academic-row submit-field-full">
              <div className="submit-field">
                <label htmlFor="manuscript-adviser">Adviser <span className="required-mark">*</span></label>
                <div className="submit-adviser-control">
                <input
                  id="manuscript-adviser"
                  value={assignmentStatus?.assignment?.adviser_name || (assignmentStatus?.status === 'pending' ? 'Awaiting adviser approval.' : 'No research adviser assigned.')}
                  readOnly
                  aria-invalid={Boolean(errors.adviser)}
                />
                {!assignmentStatus?.assignment && assignmentStatus?.status !== 'pending' && <Button type="button" variant="quiet" size="sm" onClick={() => setJoinOpen(true)}>Join Adviser</Button>}
                </div>
                {adviserResource.error && <p className="submit-field-error">{adviserResource.error}</p>}
                {assignmentStatus?.assignment && !canSubmitAssignment && <p className="submit-field-hint">Contact your Department Head to resolve this assignment.</p>}
                {errors.adviser && <p className="submit-field-error">{errors.adviser}</p>}
              </div>
              <div className="submit-field">
                <span className="submit-academic-label">Program</span>
                <p className="submit-academic-value">{isLoadingOptions ? "Loading..." : studentProgram ? studentProgram.code + " - " + studentProgram.name : "Not assigned"}</p>
              </div>
              <div className="submit-field">
                <span className="submit-academic-label">Department</span>
                <p className="submit-academic-value">{isLoadingOptions ? "Loading..." : studentDepartment?.name ?? "Not assigned"}</p>
              </div>

            </div>
            {academicProfileError && <p className="submit-field-error submit-field-full" role="alert">{academicProfileError}</p>}
          </div>
        </section>

        <section className="submit-form-section" aria-labelledby="submit-research-heading">
          <div className="submit-section-heading">
            <h2 id="submit-research-heading">Research Details</h2>
          </div>

          <div className="submit-fields-grid">
            <div className="submit-field submit-field-full">
              <KeywordSuggestions key={`${keywordContext}:${title}:${abstractText}`} token={token} title={title} abstract={abstractText} pdf={file ?? undefined} manuscriptId={savedFileName ? draftId ?? undefined : undefined}
                keywords={keywords} disabled={isSaving || isSubmitting || isLoadingOptions || submitted}
                onNotice={setNotice} onApply={values => {
                  setKeywords(current => mergeResearchKeywords(current, values));
                  setNotice({ kind: 'success', message: 'Keywords applied. You can remove or replace them before saving.' });
                }}>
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
              <span className="submit-field-hint">Press Enter or choose Add to create a keyword.</span>
              </KeywordSuggestions>
            </div>

            <div className="submit-field submit-field-full">
              <label htmlFor="manuscript-abstract">Abstract <span className="optional-mark">Optional</span></label>
              <textarea
                id="manuscript-abstract"
                value={abstractText}
                rows={4}
                placeholder="Upload a PDF to extract its original abstract, or enter it manually."
                onChange={(event) => { metadataEdited.current.abstract = true; setAbstractText(event.target.value); }}
              />
              <span className="submit-field-hint">Original abstract from your PDF. Review and edit it before saving.</span>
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
              <label htmlFor="academic-year">Academic year</label>
              <input
                id="academic-year"
                type="text"
                value="2026-2027"
                readOnly
              />
            </div>
          </div>
        </section>

        <div className="submit-actions">
          <p>Save as Draft keeps your progress. Submitting sends the manuscript to your adviser.</p>
          <div>
            <Button
              type="button"
              variant="secondary"
              disabled={isSaving || isSubmitting || isLoadingOptions || !submissionOptions || Boolean(academicProfileError)}
              onClick={saveDraft}
            >
              {isSaving ? "Saving draft..." : "Save as Draft"}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSaving || isSubmitting || submitted || isLoadingOptions || !submissionOptions || Boolean(academicProfileError) || !canSubmitAssignment}
            >
              {isSubmitting ? "Submitting..." : submitted ? "Submitted" : "Submit Manuscript"}
            </Button>
          </div>
        </div>
        </Card>
        </fieldset>
      </form>

      <Modal title="Join Research Adviser" open={joinOpen} onClose={() => setJoinOpen(false)}
        footer={<Button type="button" variant="quiet" onClick={() => setJoinOpen(false)}>Close</Button>}>
        <StudentAdviserPanel compact />
      </Modal>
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
              disabled={isSubmitting || !canSubmitAssignment}
              onClick={() => void confirmSubmission()}
            >
              {isSubmitting ? "Submitting..." : "Submit"}
            </Button>
          </>
        }
      >
        <p>Are you sure you want to submit this manuscript for Adviser review?</p>
      </Modal>
      <DuplicateManuscriptModal duplicate={duplicate} busy={isSubmitting} onClose={() => setDuplicate(null)} onConfirm={() => void confirmSubmission(true)} />
    </div>
  );
}
