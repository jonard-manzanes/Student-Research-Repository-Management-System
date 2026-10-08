Design rule for this whole project: use icons sparingly and only when they add real value. Do not add icons by default, and do not add new icons unless I explicitly ask.

An icon is allowed only if it does at least one of these:
1. Communicates state or meaning that text alone doesn't (e.g. a check for approved, a warning for a problem, a lock for restricted).
2. Replaces text where space is tight (header bell, close X, menu toggle, table row actions).
3. Is a universally recognized control (search, close, back, expand/collapse, external link).

Do NOT:
- Put an icon in every card, list item, section heading or button.
- Use the same icon repeated on every item in a list.
- Add decorative icon tiles/badges above or beside titles.
- Put two icons in one button (e.g. upload + plus). One at most, usually none.
- Add arrows to every link or row. Use an arrow only on the single main "view all" link of a section, or not at all.
- Add icons to secondary or outline buttons whose label is already clear.

Apply this cleanup to the student dashboard:
- Remove the icon tiles from the four summary cards. Text only: label, value, helper line.
- Remove the icon beside the page title.
- Submit a manuscript: text only, no upload or plus icon.
- View my manuscripts and Browse repository: text only.
- Required actions: remove the clipboard icons and per-row arrows. Keep rows clickable with a hover state. Remove the "Review revision requests" button if it duplicates the section's "View manuscripts" link.
- Recent updates: remove the bell on each item. If an item needs a visual cue, use a small unread dot only for unread items. Keep only one link ("All notifications") and remove "Open notifications".
- Keep the bell icon in the header only.

Before finishing, review every icon in the files you touched. For each one, ask: "If I remove this, is anything lost?" If not, remove it. Don't change colors, data or logic.