import { ActionButton, DeleteButton, type ActionState } from "../client";
import { IconLink } from "../ui";

type A = (p: ActionState, fd: FormData) => Promise<ActionState>;

/** Standard row controls: reorder, toggle active, edit, delete. Pass only the actions the user may run. */
export function RowActions({
  id,
  editHref,
  move,
  toggle,
  active,
  remove,
  viewHref,
}: {
  id: number;
  editHref?: string;
  move?: A;
  toggle?: A;
  active?: boolean;
  remove?: A;
  viewHref?: string;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      {move && (
        <>
          <ActionButton action={move} fields={{ id, dir: "up" }} icon="arrow_upward" variant="ghost" title="Move up" />
          <ActionButton action={move} fields={{ id, dir: "down" }} icon="arrow_downward" variant="ghost" title="Move down" />
        </>
      )}
      {toggle && (
        <ActionButton
          action={toggle}
          fields={{ id }}
          icon={active ? "visibility" : "visibility_off"}
          variant="ghost"
          title={active ? "Active — click to hide" : "Hidden — click to activate"}
          className={active ? "text-brand-600" : "text-gray-400"}
        />
      )}
      {viewHref && <IconLink href={viewHref} icon="open_in_new" label="View on site" />}
      {editHref && <IconLink href={editHref} icon="edit" label="Edit" />}
      {remove && <DeleteButton action={remove} id={id} />}
    </div>
  );
}
