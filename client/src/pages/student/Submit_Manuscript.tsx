import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { Button, Card, Modal } from "../../components/ui";

type Author = {
  id: number;
  name: string;
};

type FormErrors = Partial<
  Record<"pdf" | "title" | "authors" | "program" | "department" | "adviser", string>
>;

type Notice = {
  kind: "success" | "error";
  message: string;
};

const programs = [
  "Bachelor of Science in Information Technology",
  "Bachelor of Science in Computer Science",
  "Bachelor of Science in Information Systems",
  "Associate in Computer Technology",
];

const departments = [
  "Information Technology",
  "Computer Science",
  "Information Systems",
];

const advisers = [
  "Dr. Andrea Santos",
  "Prof. Miguel Reyes",
  "Dr. Camille Mendoza",
  "Prof. Daniel Cruz",
];

function formatFileSize(size: number) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Submit_Manuscript() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [authors, setAuthors] = useState<Author[]>([{ id: 1, name: "" }]);
  const [nextAuthorId, setNextAuthorId] = useState(2);
  const [title, setTitle] = useState("");
  const [program, setProgram] = useState("");
  const [department, setDepartment] = useState("");
  const [adviser, setAdviser] = useState("");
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
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function selectPdf(selectedFile: File) {
    const isPdf =
      selectedFile.name.toLowerCase().endsWith(".pdf") &&
      (!selectedFile.type || selectedFile.type === "application/pdf");

    if (!isPdf) {
      setErrors((current) => ({ ...current, pdf: "Please choose a PDF file." }));
      return;
    }

    setFile(selectedFile);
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
    setAuthors((current) => [...current, { id: nextAuthorId, name: "" }]);
    setNextAuthorId((current) => current + 1);
    setErrors((current) => ({ ...current, authors: undefined }));
  }

  function updateAuthor(id: number, name: string) {
    setAuthors((current) =>
      current.map((author) => (author.id === id ? { ...author, name } : author)),
    );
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
    if (!file) nextErrors.pdf = "Please attach the manuscript PDF.";
    if (!title.trim()) nextErrors.title = "Enter a title for your manuscript.";
    if (!authors.some((author) => author.name.trim())) {
      nextErrors.authors = "Add at least one author.";
    }
    if (!program) nextErrors.program = "Select a program.";
    if (!department) nextErrors.department = "Select a department.";
    if (!adviser) nextErrors.adviser = "Select an adviser.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    if (validateForm()) setConfirmOpen(true);
  }

  function saveDraft() {
    setNotice(null);
    setIsSaving(true);
    window.setTimeout(() => {
      setIsSaving(false);
      setNotice({ kind: "success", message: "Draft saved successfully." });
    }, 650);
  }

  function confirmSubmission() {
    setIsSubmitting(true);
    window.setTimeout(() => {
      setIsSubmitting(false);
      setConfirmOpen(false);
      setSubmitted(true);
      setNotice(null);
    }, 800);
  }

  function updateField<K extends "title" | "program" | "department" | "adviser">(
    field: K,
    value: string,
  ) {
    if (field === "title") setTitle(value);
    if (field === "program") setProgram(value);
    if (field === "department") setDepartment(value);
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

      <form className="submit-form" onSubmit={handleSubmit} noValidate>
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
                onClick={() => {
                  setFile(null);
                  setErrors((current) => ({ ...current, pdf: undefined }));
                  setNotice(null);
                  setSubmitted(false);
                }}
              >
                Remove
              </Button>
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
                <span className="submit-field-hint">Add all manuscript authors in order.</span>
              </div>
              <div className="author-list">
                {authors.map((author, index) => (
                  <div className="author-row" key={author.id}>
                    <label className="visually-hidden" htmlFor={`author-${author.id}`}>
                      Author {index + 1} name
                    </label>
                    <input
                      id={`author-${author.id}`}
                      type="text"
                      value={author.name}
                      placeholder={`Author ${index + 1} full name`}
                      aria-invalid={Boolean(errors.authors && !author.name.trim())}
                      onChange={(event) => updateAuthor(author.id, event.target.value)}
                    />
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      className="remove-author-button"
                      aria-label={`Remove author ${index + 1}`}
                      onClick={() => {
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
              <Button type="button" variant="quiet" size="sm" className="add-author-button" onClick={addAuthor}>
                <span aria-hidden="true">+</span> Add Author
              </Button>
            </div>

            <div className="submit-field">
              <label htmlFor="manuscript-program">Program <span className="required-mark">*</span></label>
              <select
                id="manuscript-program"
                value={program}
                aria-invalid={Boolean(errors.program)}
                onChange={(event) => updateField("program", event.target.value)}
              >
                <option value="">Select Program</option>
                {programs.map((option) => <option key={option}>{option}</option>)}
              </select>
              {errors.program && <p className="submit-field-error">{errors.program}</p>}
            </div>

            <div className="submit-field">
              <label htmlFor="manuscript-department">Department <span className="required-mark">*</span></label>
              <select
                id="manuscript-department"
                value={department}
                aria-invalid={Boolean(errors.department)}
                onChange={(event) => updateField("department", event.target.value)}
              >
                <option value="">Select Department</option>
                {departments.map((option) => <option key={option}>{option}</option>)}
              </select>
              {errors.department && <p className="submit-field-error">{errors.department}</p>}
            </div>

            <div className="submit-field submit-field-full">
              <label htmlFor="manuscript-adviser">Adviser <span className="required-mark">*</span></label>
              <select
                id="manuscript-adviser"
                value={adviser}
                aria-invalid={Boolean(errors.adviser)}
                onChange={(event) => updateField("adviser", event.target.value)}
              >
                <option value="">Select Adviser</option>
                {advisers.map((option) => <option key={option}>{option}</option>)}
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
