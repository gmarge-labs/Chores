import { useEffect } from "react";
import { useFamily } from "../../context/FamilyContext";

// Tells people when a change was refused, instead of letting it look saved.
export default function SaveErrorToast() {
  const { saveError, clearSaveError } = useFamily();
  const id = saveError?.id;

  useEffect(() => {
    if (!id) return;
    const t = setTimeout(clearSaveError, 6000);
    return () => clearTimeout(t);
  }, [id, clearSaveError]);

  if (!saveError) return null;
  return (
    <button
      type="button"
      role="alert"
      onClick={clearSaveError}
      style={{
        position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", zIndex: 100002,
        width: "max-content", maxWidth: "calc(100vw - 32px)", padding: "12px 20px", borderRadius: 18,
        border: "2px solid rgba(255,255,255,0.7)", background: "#a83232", color: "white",
        fontFamily: "'Baloo 2', cursive", fontWeight: 700, fontSize: "1rem", cursor: "pointer",
        boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
      }}
    >
      {saveError.text}
    </button>
  );
}
