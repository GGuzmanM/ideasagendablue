-- Modo cumpleañero por usuario (05-dic-2026): guarda la fecha (YYYY-MM-DD, hora Lima) en la que el
-- administrador marcó el cumpleaños del usuario. Al cambiar de día expira automáticamente.
ALTER TABLE "usuarios" ADD COLUMN IF NOT EXISTS "cumpleanosDia" TEXT;
