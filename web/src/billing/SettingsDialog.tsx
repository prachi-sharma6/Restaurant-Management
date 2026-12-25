import { EditDialog } from '../components/EditDialog';
import { inputStyle } from '../components/form';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import type { BillingSettings } from './billing';

const RATES = {
  0: 'No GST',
  5: '5% (most restaurants)',
  18: '18% (restaurants in expensive hotels)',
};

interface SettingsDialogProps {
  settings: BillingSettings;
  change: Change;
  onClose: () => void;
}

export function SettingsDialog({ settings, change, onClose }: SettingsDialogProps) {
  const save = (form: FormData) =>
    change(() =>
      api('/billing/settings', {
        method: 'PUT',
        json: {
          businessName: form.get('businessName'),
          address: form.get('address'),
          gstin: form.get('gstin'),
          gstPercent: Number(form.get('gstPercent')),
          waiterDiscountPercent: Number(form.get('waiterDiscountPercent')),
        },
      }),
    );

  return (
    <EditDialog title="GST and bill settings" onSave={save} onClose={onClose}>
      <label className="mt-5 block font-semibold">
        GST on the bill
        <select
          name="gstPercent"
          defaultValue={settings.gstPercent}
          className={inputStyle}
        >
          {Object.entries(RATES).map(([rate, label]) => (
            <option key={rate} value={rate}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-1.5 text-muted">
        It is added to your menu prices. Ask your accountant which rate applies to you.
      </p>
      <label className="mt-4 block font-semibold">
        GSTIN
        <input
          name="gstin"
          defaultValue={settings.gstin}
          maxLength={15}
          autoComplete="off"
          autoCapitalize="characters"
          className={`${inputStyle} uppercase`}
        />
      </label>
      <label className="mt-4 block font-semibold">
        Registered business name (if different)
        <input
          name="businessName"
          defaultValue={settings.businessName}
          maxLength={100}
          className={inputStyle}
        />
      </label>
      <label className="mt-4 block font-semibold">
        Address on the bill
        <input
          name="address"
          defaultValue={settings.address}
          maxLength={200}
          className={inputStyle}
        />
      </label>
      <label className="mt-4 block font-semibold">
        Most a waiter may take off, in %
        <input
          type="number"
          name="waiterDiscountPercent"
          defaultValue={settings.waiterDiscountPercent}
          required
          min={0}
          max={100}
          step={1}
          className={inputStyle}
        />
      </label>
      <p className="mt-4 text-muted">Bills that are already paid stay as they are.</p>
    </EditDialog>
  );
}
