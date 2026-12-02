/**
 * ExifDetails lists a submitted photo's EXIF fields (camera, lens, exposure,
 * date taken, ...) as label/value rows. `fields` is the [[label, value], ...]
 * list the submissions API returns; nothing renders when it's empty.
 */
export function ExifDetails({ fields }) {
  if (!fields?.length) return null;

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pt-2 mt-2 font-sans text-xs border-t border-sand-200">
      {fields.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-sand-400">{label}</dt>
          <dd className="break-words text-sand-600">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
