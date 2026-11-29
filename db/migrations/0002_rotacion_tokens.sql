-- 0002 Rotación de tokens de renovación con margen de repetición (docs/REVISION-LOGIN.md, hallazgo R2).
-- replaced_by: token que sustituyó a este al rotar. NULL si se revocó por cierre de sesión.
-- Con revoked_at (hora de la rotación) permite repetir la renovación dentro del margen con el mismo resultado.

ALTER TABLE refresh_tokens
  ADD COLUMN replaced_by uuid REFERENCES refresh_tokens(id) ON DELETE SET NULL;
