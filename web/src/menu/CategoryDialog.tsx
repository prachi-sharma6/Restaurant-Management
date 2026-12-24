import { EditDialog } from '../components/EditDialog';
import { inputStyle } from '../components/form';
import { api } from '../lib/api';
import type { Change } from '../lib/useWorkspace';
import type { Category } from './menu';

interface CategoryDialogProps {
  /** Leave out to add a new category. */
  category?: Category;
  change: Change;
  onClose: () => void;
}

export function CategoryDialog({ category, change, onClose }: CategoryDialogProps) {
  const path = `/menu/categories/${category?.id}`;
  const save = (form: FormData) => {
    const json = { name: form.get('name') };
    return change(() =>
      category
        ? api(path, { method: 'PATCH', json })
        : api('/menu/categories', { method: 'POST', json }),
    );
  };

  return (
    <EditDialog
      title={category ? 'Edit category' : 'New category'}
      deleteLabel="Delete category"
      onSave={save}
      onDelete={category && (() => change(() => api(path, { method: 'DELETE' })))}
      onClose={onClose}
    >
      <label className="mt-6 block font-semibold">
        Name
        <input
          name="name"
          required
          maxLength={60}
          defaultValue={category?.name}
          className={inputStyle}
        />
      </label>
    </EditDialog>
  );
}
