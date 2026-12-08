export function destinationMatchSql(itemAlias, destinationParameter) {
  return `EXISTS (
    SELECT 1
    FROM destinations d
    WHERE d.slug = ${destinationParameter}
      AND d.is_active = TRUE
      AND (
        ${itemAlias}.destination_slug = d.slug
        OR (
          ${itemAlias}.destination_slug IS NULL
          AND (
            lower(regexp_replace(btrim(${itemAlias}.location), '[[:space:]–—]+', '-', 'g')) = d.slug
            OR (
              d.slug = 'mombasa-malindi-highway'
              AND lower(btrim(${itemAlias}.location)) = 'mombasa'
            )
          )
        )
      )
  )`;
}
