import { inputStyle } from './form';

/** An empty field is left out, because an empty text is not an address. */
export const emailFrom = (form: FormData) => String(form.get('email') ?? '') || undefined;

export function EmailField() {
  return (
    <label className="mt-5 block font-semibold">
      Email for a confirmation (optional)
      <input
        name="email"
        type="email"
        autoComplete="email"
        maxLength={254}
        className={inputStyle}
      />
    </label>
  );
}
