import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import {
  requestAccountDeletion,
  signOutMember,
  updateMemberProfile,
} from '../store/hackaddaStore';
import type { MemberProfile } from '../types/hackadda';

export const ProfilePage: React.FC = () => {
  const { store, currentUser } = useAppStore();
  const navigate = useNavigate();

  const [name, setName] = useState(currentUser?.name ?? '');
  const [college, setCollege] = useState(currentUser?.college ?? '');
  const [intro, setIntro] = useState(currentUser?.introduction ?? '');
  const [skillsText, setSkillsText] = useState(currentUser?.skills.join(', ') ?? '');
  const [interestsText, setInterestsText] = useState(currentUser?.interests.join(', ') ?? '');
  const [availability, setAvailability] = useState(
    currentUser?.availability ?? 'Weekends & evenings (IST)'
  );
  const [experience, setExperience] = useState<MemberProfile['experience']>(
    currentUser?.experience ?? 'Beginner-friendly'
  );
  const [portfolioUrl, setPortfolioUrl] = useState(currentUser?.portfolioUrl ?? '');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Account deletion flow
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletedBanner, setDeletedBanner] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name);
      setCollege(currentUser.college);
      setIntro(currentUser.introduction);
      setSkillsText(currentUser.skills.join(', '));
      setInterestsText(currentUser.interests.join(', '));
      setAvailability(currentUser.availability);
      setExperience(currentUser.experience);
      setPortfolioUrl(currentUser.portfolioUrl);
      setFieldErrors({});
      setSaveMessage(null);
      setDeleteError(null);
    }
  }, [currentUser?.id]);

  if (deletedBanner) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12">
        <div className="max-w-lg border-2 border-light-on-surface bg-light-surface-container-lowest p-6 sm:p-8 flex flex-col gap-5">
          <h1 className="font-headline text-headline-md">Account deletion scheduled</h1>
          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            Your public profile is hidden immediately, active sessions have been signed out, and pending join requests are closed. Full erasure completes by the 30-day retention deadline.
          </p>
          <Link
            to="/explore"
            className="self-start px-5 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Return to Explore
          </Link>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12">
        <div className="max-w-lg border border-light-on-surface bg-light-surface-container-lowest p-6 sm:p-8 flex flex-col gap-5">
          <p className="font-mono text-mono-sm text-light-primary uppercase">SIGN IN REQUIRED</p>
          <h1 className="font-headline text-headline-md">Sign in to manage your profile</h1>
          <button
            type="button"
            onClick={() => navigate('/auth?returnTo=/profile')}
            className="self-start px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  const parsedSkills = skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const ledTeamsCount = store.teams.filter(
    (t) => t.leaderId === currentUser.id && t.status !== 'archived'
  ).length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setFieldErrors({});
    const res = await updateMemberProfile({
      name,
      college,
      introduction: intro,
      skills: parsedSkills,
      availability,
      portfolioUrl,
      experience,
      interests: interestsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setSaving(false);
    if (!res.ok) {
      setFieldErrors(res.fieldErrors ?? {});
      return;
    }
    setSaveMessage('Profile saved and public preview updated.');
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    const res = await requestAccountDeletion(deletePassword);
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(res.error || 'Could not delete account.');
      return;
    }
    setDeletedBanner(true);
  };

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      <div className="border-b border-light-on-surface pb-6 flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
            DEVELOPER PROFILE &amp; PRIVACY
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            Profile &amp; Account
          </h1>
        </div>
        <button
          type="button"
          onClick={async () => {
            await signOutMember();
            navigate('/auth');
          }}
          className="px-5 min-h-[44px] inline-flex items-center border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md hover:border-light-on-surface self-start md:self-auto"
        >
          Sign out
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Left: Editable Profile Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant p-6 lg:p-8 flex flex-col gap-5"
        >
          <h2 className="font-headline text-headline-md border-b border-light-outline-variant pb-3">
            Edit Developer Profile
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Display name (required)</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
              />
              {fieldErrors.name && (
                <span className="font-body text-body-sm text-light-error">{fieldErrors.name}</span>
              )}
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">College / Campus (optional)</span>
              <input
                type="text"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
              />
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Introduction (required)</span>
            <textarea
              rows={3}
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
              className="w-full p-gutter-sm border border-light-outline-variant rounded-none font-body text-body-md"
            />
            {fieldErrors.introduction && (
              <span className="font-body text-body-sm text-light-error">
                {fieldErrors.introduction}
              </span>
            )}
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Core skills (required)</span>
              <input
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
              />
              {fieldErrors.skills && (
                <span className="font-body text-body-sm text-light-error">{fieldErrors.skills}</span>
              )}
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Availability (required)</span>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
              >
                <option>Weekends &amp; evenings (IST)</option>
                <option>Full-time during sprints</option>
                <option>Remote only</option>
                <option>Evenings &amp; hackathon weekends (IST)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Experience level</span>
              <select
                value={experience}
                onChange={(e) => setExperience(e.target.value as MemberProfile['experience'])}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
              >
                <option>Beginner-friendly</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Interests (optional)</span>
              <input
                type="text"
                value={interestsText}
                onChange={(e) => setInterestsText(e.target.value)}
                className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
              />
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Portfolio / GitHub URL (HTTPS only)</span>
            <input
              type="text"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://github.com/username"
              className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
            />
            {fieldErrors.portfolioUrl && (
              <span className="font-body text-body-sm text-light-error">
                {fieldErrors.portfolioUrl}
              </span>
            )}
          </label>

          {saveMessage && (
            <div className="p-4 bg-success-container border border-success font-body text-body-sm text-on-success-container">
              {saveMessage}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-6 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              {saving ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </form>

        {/* Right: Public Preview + Account Deletion */}
        <aside className="lg:col-span-5 flex flex-col gap-6">
          <section className="bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <h2 className="font-headline text-headline-sm">Public Profile Preview</h2>
              <span className="font-mono text-mono-sm text-light-primary uppercase">EMAIL HIDDEN</span>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-headline text-headline-md">{name || 'Unnamed Builder'}</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {college || 'College unspecified'} · {availability}
              </p>
            </div>
            <p className="font-body text-body-sm text-light-on-surface leading-relaxed">{intro}</p>
            <div className="flex flex-wrap gap-2 py-1">
              {parsedSkills.map((sk) => (
                <span
                  key={sk}
                  className="px-2.5 py-1 bg-light-surface-container border border-light-outline-variant font-mono text-mono-sm"
                >
                  {sk}
                </span>
              ))}
            </div>
            {portfolioUrl && !fieldErrors.portfolioUrl && (
              <p className="font-mono text-mono-sm text-light-on-surface-variant break-all">
                {portfolioUrl}
              </p>
            )}
          </section>

          {/* Account Deletion Flow */}
          <section className="bg-light-error-container/40 border border-light-error p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-error-container">
              Delete Account
            </h2>
            <p className="font-body text-body-sm text-light-on-surface leading-relaxed">
              Immediately hides your profile, signs you out everywhere, and closes pending join requests. If you lead a team, transfer leadership or archive your team first.
            </p>
            {ledTeamsCount > 0 && (
              <p className="font-body text-body-sm text-light-on-error-container font-medium">
                You currently lead {ledTeamsCount} active team{ledTeamsCount > 1 ? 's' : ''}.{' '}
                <Link to="/workspace" className="underline">
                  Open Leader Workspace
                </Link>{' '}
                to transfer or archive first.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowDeleteBox((v) => !v)}
              className="self-start px-5 min-h-[44px] border border-light-error text-light-error bg-light-surface-container-lowest font-label text-label-md"
            >
              Request account deletion
            </button>

            {showDeleteBox && (
              <div className="border-t border-light-error pt-4 flex flex-col gap-3">
                <p className="font-mono text-mono-sm text-light-on-error-container">
                  Re-enter password to confirm permanent deletion (demo password:{' '}
                  <strong>{currentUser.password}</strong>):
                </p>
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3 min-h-[44px] border border-light-error bg-light-surface-container-lowest font-body text-body-md"
                />
                {deleteError && (
                  <p role="alert" className="font-body text-body-sm text-light-on-error-container font-semibold">
                    {deleteError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="px-5 min-h-[44px] bg-light-error text-light-on-error font-label text-label-md self-start"
                >
                  {deleting ? 'Processing...' : 'Confirm delete account'}
                </button>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
