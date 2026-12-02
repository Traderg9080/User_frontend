"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BadgeCheck, Camera, Save, X, ZoomIn } from "lucide-react";
import Cropper, { type Area } from "react-easy-crop";
import { createCroppedImage } from "@/lib/crop-image";
import { updateUserProfile, uploadUserAvatar, type UserProfile } from "@/services/profile";

type Props = {
  open: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onUpdated: (profile: UserProfile) => void;
};

export function UserProfileModal({ open, profile, onClose, onUpdated }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [career, setCareer] = useState("");
  const [country, setCountry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [imageToCrop, setImageToCrop] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name ?? "");
    setPhone(profile.phone ?? "");
    setWhatsappNumber(profile.whatsappNumber ?? "");
    setCareer(profile.career ?? "");
    setCountry(profile.country ?? "");
  }, [profile, open]);

  if (!open) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    try {
      const updated = await updateUserProfile({
        name: name.trim(), phone: phone.trim(), whatsappNumber: whatsappNumber.trim(),
        career: career.trim(), country: country.trim(),
      });
      onUpdated(updated); setSuccess("Your profile was updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update profile.");
    } finally { setBusy(false); }
  }

  function selectAvatar(file?: File) {
    if (!file) return;
    setError(""); setSuccess("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPG, PNG or WebP image.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose an image smaller than 5 MB.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageToCrop(typeof reader.result === "string" ? reader.result : null);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
    };
    reader.onerror = () => setError("Could not read the selected image.");
    reader.readAsDataURL(file);
  }

  async function saveCroppedAvatar() {
    if (!imageToCrop || !croppedAreaPixels) {
      setError("Select and position the crop area first.");
      return;
    }
    setBusy(true); setError(""); setSuccess("");
    try {
      const croppedFile = await createCroppedImage(imageToCrop, croppedAreaPixels);
      const updated = await uploadUserAvatar(croppedFile);
      onUpdated(updated);
      setImageToCrop(null);
      setSuccess("Profile photo updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload profile photo.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="user-profile-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="user-profile-modal" role="dialog" aria-modal="true" aria-labelledby="user-profile-title">
        <header className="user-profile-modal-head">
          <div><span className="user-profile-eyebrow">ACCOUNT PROFILE</span><h2 id="user-profile-title">Your profile</h2><p>Manage the personal details connected to your Trader Bridge account.</p></div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close profile"><X size={19}/></button>
        </header>
        <div className="user-profile-identity">
          <div className="user-profile-photo">
            {profile?.avatarUrl ? <img src={profile.avatarUrl} alt="Your profile" /> : <span>{(profile?.name || "U").slice(0,1).toUpperCase()}</span>}
          </div>
          <div className="user-profile-identity-copy">
            <strong>{profile?.name || "User"}</strong><span>{profile?.email || ""}</span>
            <small>{profile?.emailVerified ? <><BadgeCheck size={13}/> Verified email</> : "Email not verified"}</small>
          </div>
          <button type="button" className="user-profile-photo-button" disabled={busy} onClick={() => fileRef.current?.click()}><Camera size={15}/> Change photo</button>
          <input ref={fileRef} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => selectAvatar(e.target.files?.[0])}/>
        </div>
        {imageToCrop && (
          <div className="avatar-crop-panel">
            <div className="avatar-crop-heading">
              <div><strong>Adjust profile photo</strong><span>Move the image and zoom to fit the square frame</span></div>
              <button type="button" className="icon-button" onClick={() => setImageToCrop(null)} aria-label="Cancel crop"><X size={17}/></button>
            </div>
            <div className="avatar-crop-stage">
              <Cropper
                image={imageToCrop}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_area, pixels) => setCroppedAreaPixels(pixels)}
              />
            </div>
            <label className="avatar-zoom-control"><ZoomIn size={15}/><span>Zoom</span><input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))}/></label>
            <div className="avatar-crop-actions">
              <button type="button" className="button button-secondary" onClick={() => { setImageToCrop(null); if (fileRef.current) fileRef.current.value = ""; }}>Cancel</button>
              <button type="button" className="button button-primary" disabled={busy} onClick={() => void saveCroppedAvatar()}>{busy ? "Uploading..." : "Crop & save photo"}</button>
            </div>
          </div>
        )}
        <form className="user-profile-form" onSubmit={submit}>
          <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required /></label>
          <label>Email address<input value={profile?.email ?? ""} readOnly /></label>
          <div className="user-profile-form-grid">
            <label>Phone number<input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder="+91..." /></label>
            <label>WhatsApp number<input value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} maxLength={30} placeholder="+91..." /></label>
            <label>Career / profession<input value={career} onChange={(e) => setCareer(e.target.value)} maxLength={120} placeholder="Your profession" /></label>
            <label>Country<input value={country} onChange={(e) => setCountry(e.target.value)} maxLength={80} placeholder="Your country" /></label>
          </div>
          <div className="user-profile-meta">
            <span>Plan <strong>{profile?.planLabel || "Starter"}</strong></span>
            <span>Wallet credits <strong>{(profile?.credits ?? 0).toLocaleString()}</strong></span>
            <span>AI requests <strong>{profile?.aiRequests ?? 0}</strong></span>
            <span>Account <strong>{profile?.status || "—"}</strong></span>
          </div>
          {error && <p className="user-profile-error" role="alert">{error}</p>}
          {success && <p className="user-profile-success" role="status">{success}</p>}
          <footer className="user-profile-modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose}>Close</button>
            <button type="submit" className="button button-primary" disabled={busy || !profile}><Save size={15}/>{busy ? "Saving..." : "Save profile"}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
