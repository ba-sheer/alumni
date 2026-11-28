import { esc } from './html.ts';
export const avatar = (m: { avatar: string | null; name: string }, cls = ''): string => m.avatar
  ? `<img class="avatar ${cls}" src="${esc(m.avatar)}" alt="" width="48" height="48" loading="lazy">`
  : `<span class="avatar ${cls}" aria-hidden="true">${esc((m.name || '?').split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase())}</span>`;
/** <option> list; `all` adds a leading empty "All ..." choice. */
export const options = (values: readonly (string | number)[], current: unknown, all?: string): string =>
  `${all ? `<option value="">${all}</option>` : ''}${values.map(v => `<option ${String(v) === String(current) ? 'selected' : ''}>${esc(v)}</option>`).join('')}`;
export const notice = (kind: 'success' | 'error', text: string): string => `<p class="notice ${kind}" role="${kind === 'error' ? 'alert' : 'status'}">${text}</p>`;
export type FieldKey = 'name' | 'grad_year' | 'github';
const MSG: Record<FieldKey, string> = { name: 'Enter a name.', grad_year: 'Enter a four-digit year between 1990 and 2100.', github: 'Use a GitHub username or a github.com link.' };
export const invalid = (errors: readonly FieldKey[], k: FieldKey): string => (errors.includes(k) ? ` aria-invalid="true" aria-describedby="err-${k}"` : '');
export const fieldError = (errors: readonly FieldKey[], k: FieldKey): string => (errors.includes(k) ? `<span class="field-error" id="err-${k}">${MSG[k]}</span>` : '');
/** The listing fields a member edits on /profile and a reviewer fills in on /admin/add. */
export const profileFields = (v: { bio: string; grad_year: string; currently: string; location: string; skills: string; github: string; socials: string }, errors: readonly FieldKey[] = []): string =>
  `<label>Description<textarea name="bio" rows="4" maxlength="600">${esc(v.bio)}</textarea></label>
  <label>Class year<input name="grad_year" inputmode="numeric" value="${esc(v.grad_year)}"${invalid(errors, 'grad_year')}>${fieldError(errors, 'grad_year')}</label>
  <label>Currently (role and company)<input name="currently" value="${esc(v.currently)}" placeholder="Engineer at Acme"></label>
  <label>Location<input name="location" value="${esc(v.location)}"></label>
  <label>Skills, separated by commas<input name="skills" value="${esc(v.skills)}"></label>
  <label>GitHub username or URL<input name="github" value="${esc(v.github)}"${invalid(errors, 'github')}>${fieldError(errors, 'github')}</label>
  <label>Other links, one per line<textarea name="socials" rows="3">${esc(v.socials)}</textarea></label>`;