import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bell, CheckCheck, Edit3, Eye, LogOut, PackageCheck, Plus, Trash2 } from 'lucide-react';
import { useArtVerse } from '../context/ArtVerseContext';
import { artverseApi } from '../services/artverseApi';
import type { ArtistCV } from '../types/artverse';
import { ArtworkImage, ProfileAvatar } from '../data/artworkImages';
import { ImageCropDialog, readFileAsDataUrl } from '../components/ui/ImageCropDialog';
import { MyClassesSection } from '../components/classes/MyClassesSection';
import {
  formatAvailabilityLabel,
  formatCategoryLabel,
  formatMoney,
  formatOfferStatusLabel,
  formatRoleLabel,
  formatShortDate,
  formatSaleModeLabel,
} from '../utils/formatters';
import { ARTIST_CV_STATUS_LABELS, validateArtistCV } from '../utils/artistCV';
import atelierCover from '../assets/images/atelier_editorial_cover_1792993242654.webp';

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const DashboardPage: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const {
    artworks,
    offers,
    orderIntents,
    purchaseRequests,
    purchaseRequestError,
    purchases,
    purchaseArtworks,
    notifications,
    notificationError,
    markNotificationRead,
    savedArtworkIds,
    followedArtistIds,
    posts,
    currentUser,
    authMode,
    logout,
    updateProfileAvatar,
    deleteArtwork,
    getArtworkById,
    getProfileById,
  } = useArtVerse();

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notificationActionError, setNotificationActionError] = useState<string | null>(null);
  const [profilePhotoUploading, setProfilePhotoUploading] = useState(false);
  const [profilePhotoError, setProfilePhotoError] = useState<string | null>(null);
  const [profilePhotoCropFile, setProfilePhotoCropFile] = useState<File | null>(null);
  const [artistCv, setArtistCv] = useState<ArtistCV | null>(null);
  const [cvDraft, setCvDraft] = useState<Partial<ArtistCV>>({
    biography: '',
    artisticStatement: '',
    education: '',
    experience: '',
    exhibitions: '',
    awards: '',
    specialisation: '',
    status: 'draft',
  });
  const [cvErrors, setCvErrors] = useState<string[]>([]);
  const [cvNotice, setCvNotice] = useState<string | null>(null);
  const [cvSaving, setCvSaving] = useState(false);
  const [cvSubmitting, setCvSubmitting] = useState(false);
  const [cvFormOpen, setCvFormOpen] = useState(false);
  const role = currentUser?.role;

  useEffect(() => {
    if (role !== 'artist') return;
    let cancelled = false;
    artverseApi.fetchArtistCV()
      .then((data) => {
        if (!cancelled) {
          const nextCv = data.cv;
          setArtistCv(nextCv);
          if (nextCv) {
            setCvDraft({
              id: nextCv.id,
              artistId: nextCv.artistId,
              biography: nextCv.biography,
              artisticStatement: nextCv.artisticStatement,
              education: nextCv.education,
              experience: nextCv.experience,
              exhibitions: nextCv.exhibitions,
              awards: nextCv.awards,
              specialisation: nextCv.specialisation,
              status: nextCv.status,
              adminFeedback: nextCv.adminFeedback,
              reviewedBy: nextCv.reviewedBy,
              reviewedAt: nextCv.reviewedAt,
              submittedAt: nextCv.submittedAt,
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setCvNotice('Unable to load your artist CV right now.');
      });
    return () => {
      cancelled = true;
    };
  }, [role]);

  const managedOwnerId = currentUser?.id;

  const managedListings = artworks.filter(
    (art) => Boolean(managedOwnerId) && art.artistId === managedOwnerId
  );

  const incomingOffers = offers.filter(
    (o) =>
      managedListings.some((art) => art.id === o.artworkId) ||
      o.recipientId === managedOwnerId
  );

  const savedWorks = artworks.filter((a) => savedArtworkIds.includes(a.id));

  const handleCvFieldChange = (field: keyof typeof cvDraft, value: string) => {
    setCvDraft((current) => ({ ...current, [field]: value }));
    setCvErrors([]);
    setCvNotice(null);
  };

  const handleCvFormToggle = (open: boolean) => {
    setCvFormOpen(open);
    if (open && !artistCv) {
      setCvDraft({
        biography: '',
        artisticStatement: '',
        education: '',
        experience: '',
        exhibitions: '',
        awards: '',
        specialisation: '',
        status: 'draft',
      });
    }
    setCvErrors([]);
    setCvNotice(null);
  };

  const handleSaveCv = async (submit = false) => {
    if (!currentUser || role !== 'artist') return;
    setCvNotice(null);

    const draft = {
      ...cvDraft,
      artistId: currentUser.id,
      status: submit ? 'pending' : 'draft',
    } as Partial<ArtistCV>;

    if (submit) {
      const errors = validateArtistCV(draft);
      if (errors.length > 0) {
        setCvErrors(errors);
        setCvNotice('Please complete all required fields before submitting your CV.');
        return;
      }
    }

    try {
      if (submit) setCvSubmitting(true); else setCvSaving(true);
      const result = submit
        ? await artverseApi.submitArtistCV(draft)
        : await artverseApi.saveArtistCV(draft);
      setArtistCv(result.cv);
      setCvDraft({
        id: result.cv.id,
        artistId: result.cv.artistId,
        biography: result.cv.biography,
        artisticStatement: result.cv.artisticStatement,
        education: result.cv.education,
        experience: result.cv.experience,
        exhibitions: result.cv.exhibitions,
        awards: result.cv.awards,
        specialisation: result.cv.specialisation,
        status: result.cv.status,
        adminFeedback: result.cv.adminFeedback,
        reviewedBy: result.cv.reviewedBy,
        reviewedAt: result.cv.reviewedAt,
        submittedAt: result.cv.submittedAt,
      });
      setCvErrors([]);
      setCvNotice(
        submit
          ? 'Your Artist CV has been submitted successfully and is awaiting administrative review.'
          : 'Your Artist CV draft has been saved.'
      );
    } catch (error) {
      setCvNotice(error instanceof Error ? error.message : 'Unable to save your CV.');
    } finally {
      if (submit) setCvSubmitting(false); else setCvSaving(false);
    }
  };

  const totalPortfolioValue = managedListings.reduce(
    (acc, item) => acc + item.price,
    0
  );

  const handleConfirmDelete = async (artworkId: string) => {
    setDeletingId(artworkId);
    try {
      await deleteArtwork(artworkId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    setNotificationActionError(null);
    try {
      await markNotificationRead(notificationId);
    } catch (err) {
      setNotificationActionError(
        err instanceof Error ? err.message : 'Unable to update notification.'
      );
    }
  };

  const handleProfilePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    setProfilePhotoError(null);
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfilePhotoError('Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfilePhotoError('Profile photos must be 5 MB or smaller.');
      return;
    }

    // Open the built-in crop editor; upload continues once the photo is framed.
    setProfilePhotoCropFile(file);
  };

  const uploadProfilePhoto = async (dataUrl: string) => {
    setProfilePhotoUploading(true);
    setProfilePhotoError(null);
    try {
      await updateProfileAvatar(dataUrl);
    } catch (error) {
      setProfilePhotoError(
        error instanceof Error ? error.message : 'Unable to upload profile photo.'
      );
    } finally {
      setProfilePhotoUploading(false);
    }
  };

  const kpiCards =
    role === 'artist'
      ? [
          {
            label: 'Managed Studio Listings',
            value: String(managedListings.length),
            sub: 'Works in your artist portfolio',
          },
          {
            label: 'Catalogue Asking Value',
            value: formatMoney(totalPortfolioValue, 'USD'),
            sub: 'Across your listed works',
          },
          {
            label: 'Collector Offers',
            value: String(incomingOffers.length),
            sub: `${incomingOffers.filter((offer) => offer.status === 'pending').length} awaiting response`,
          },
          {
            label: 'Saved Artworks',
            value: String(savedWorks.length),
            sub: 'Works in your personal shortlist',
          },
        ]
      : role === 'collector'
        ? [
            {
              label: 'Saved Artworks',
              value: String(savedWorks.length),
              sub: 'Works in your personal shortlist',
            },
            {
              label: 'Purchase Requests',
              value: String(purchaseRequests.length),
              sub: 'Awaiting or past administrator decisions',
            },
            {
              label: 'My Purchases',
              value: String(purchases.length),
              sub: 'Approved purchases, saved across sessions',
            },
            {
              label: 'Negotiation Intents',
              value: String(orderIntents.length),
              sub: 'Created during this session only',
            },
          ]
        : [
            {
              label: 'Saved Artworks',
              value: String(savedWorks.length),
              sub: 'Works in your personal shortlist',
            },
            {
              label: 'Artists Followed',
              value: String(followedArtistIds.length),
              sub: 'Studios in your network',
            },
            {
              label: 'Community Posts',
              value: String(posts.length),
              sub: 'Stories and studio dispatches',
            },
            {
              label: 'Artwork to Explore',
              value: String(artworks.length),
              sub: 'Browse the public catalogue',
            },
          ];

  const profileBackdropImage =
    role === 'artist'
      ? currentUser?.coverUrl || currentUser?.avatarUrl || atelierCover
      : atelierCover;

  return (
    <div className="w-full relative isolate">
      <div
        className="absolute inset-0 -z-10"
        style={{
          backgroundImage: `url("${profileBackdropImage}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
          opacity: 0.07,
        }}
      />
      <div 
        className="absolute inset-0 -z-10"
        style={{
          background: 'linear-gradient(to bottom, rgba(250, 248, 243, 0.94) 0%, rgba(247, 243, 237, 0.96) 100%)',
        }}
      />
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8 sm:py-12 lg:py-16 space-y-10 sm:space-y-12">
        {/* Member Dashboard Header */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: EASE_OUT }}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-[#E6DFD3]"
        >
          <div className="flex items-center gap-4 min-w-0">
            <ProfileAvatar
              name={currentUser?.fullName || 'Louvre Singa Member'}
              avatarKey={currentUser?.avatarUrl}
              sizeClass="w-12 h-12 sm:w-14 sm:h-14 text-base sm:text-lg"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wide text-[#8C6828]">
                {currentUser
                  ? `Member Account · ${formatRoleLabel(currentUser.role)}`
                  : 'Member Dashboard'}
              </p>
              <h1 className="font-serif text-2xl sm:text-4xl font-semibold text-[#141312] mt-0.5 text-balance truncate">
                {currentUser
                  ? role === 'artist'
                    ? `${currentUser.fullName} — Studio`
                    : `${currentUser.fullName} — ${formatRoleLabel(currentUser.role)} Dashboard`
                  : 'Member Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
            {currentUser && (
              <label className="inline-flex items-center px-4 py-2.5 text-xs font-medium bg-white border border-[#D8D0C1] text-[#3B352F] rounded-xl hover:border-[#B38B40] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleProfilePhotoChange}
                  disabled={profilePhotoUploading}
                  className="sr-only"
                  aria-label="Upload profile photo"
                />
                {profilePhotoUploading
                  ? 'Uploading photo...'
                  : currentUser.avatarUrl
                    ? 'Change profile photo'
                    : 'Upload profile photo'}
              </label>
            )}
            {currentUser?.role === 'artist' && (
              <Link
                to={`/artists/${currentUser.id}`}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs font-medium bg-white border border-[#D8D0C1] text-[#3B352F] rounded-xl hover:border-[#B38B40] transition-colors whitespace-nowrap shrink-0"
              >
                View Artist Profile
              </Link>
            )}

            {currentUser?.role === 'artist' && (
              <Link
                to="/add-artwork"
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs font-medium bg-[#B38B40] text-[#141312] rounded-xl hover:bg-[#C69D4E] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Publish New Artwork
              </Link>
            )}

            {currentUser ? (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-white border border-[#D8D0C1] text-[#3B352F] rounded-xl hover:border-[#B38B40] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center px-4 py-2.5 text-xs font-medium bg-white border border-[#D8D0C1] text-[#141312] rounded-xl hover:border-[#B38B40] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In to Save Portfolio
              </Link>
            )}
            {profilePhotoError && (
              <p className="w-full text-xs text-red-700" role="alert">
                {profilePhotoError}
              </p>
            )}
          </div>
        </motion.div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {kpiCards.map((kpi, idx) => (
            <motion.div
              key={kpi.label}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.24,
                delay: idx * 0.05,
                ease: EASE_OUT,
              }}
              className="p-6 bg-white border border-[#E6DFD3] rounded-2xl hover:border-[#D3C7B2] transition-colors"
            >
              <p className="text-xs text-[#7A7267]">{kpi.label}</p>
              <p className="font-mono text-3xl font-semibold text-[#141312] tabular-nums mt-2">
                {kpi.value}
              </p>
              <p className="text-xs text-[#6B655E] mt-1.5">{kpi.sub}</p>
            </motion.div>
          ))}
        </div>

        {role === 'artist' && (
        <section className="space-y-5">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#141312]">
                Studio Inventory & Listings
              </h2>
              <p className="text-xs text-[#6B655E] mt-1">
                Manage pricing, availability, and acquisition terms for published works.
              </p>
            </div>
            <Link
              to="/add-artwork"
              className="text-xs font-medium text-[#8C6828] hover:text-[#141312] transition-colors whitespace-nowrap"
            >
              + Add Listing
            </Link>
          </div>

          {managedListings.length === 0 ? (
            <div className="p-12 bg-white border border-[#E6DFD3] rounded-2xl text-center space-y-4">
              <h3 className="font-serif text-2xl font-semibold text-[#141312]">
                No studio listings published yet
              </h3>
              <p className="text-sm text-[#5C554C] max-w-md mx-auto">
                Upload your first original painting, sculpture, photograph, or edition to
                open collector inquiries and offers.
              </p>
              <Link
                to="/add-artwork"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#B38B40] text-[#141312] rounded-xl hover:bg-[#C69D4E] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create First Listing
              </Link>
            </div>
          ) : (
            <>
              {/* Mobile Responsive Card List */}
              <div className="md:hidden space-y-3">
                {managedListings.map((art) => (
                  <div
                    key={art.id}
                    className="p-4 bg-white border border-[#E6DFD3] rounded-2xl space-y-3"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#E6DFD3] shrink-0">
                        <ArtworkImage imageKey={art.imageKey} alt={art.title} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/artwork/${art.id}`}
                          className="font-serif text-lg font-semibold text-[#141312] hover:text-[#B38B40] transition-colors block truncate"
                        >
                          {art.title}
                        </Link>
                        <p className="text-xs text-[#7A7267] tabular-nums truncate">
                          {formatCategoryLabel(art.category)} · {art.dimensions} · {art.year}
                        </p>
                        <p className="font-mono text-sm font-medium text-[#141312] tabular-nums mt-0.5">
                          {formatMoney(art.price, art.currency)} {art.currency}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#ECE6DA] flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#5C554C] truncate">
                        {formatAvailabilityLabel(art.availability)} ·{' '}
                        {formatSaleModeLabel(art.saleMode)}
                      </span>
                      {confirmDeleteId === art.id ? (
                        <div className="inline-flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={deletingId === art.id}
                            onClick={() => handleConfirmDelete(art.id)}
                            className="px-2.5 py-1.5 text-xs font-medium bg-[#992E24] text-white rounded-lg"
                          >
                            {deletingId === art.id ? 'Removing...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 text-xs text-[#5C554C]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <Link
                            to={`/artwork/${art.id}`}
                            aria-label={`View ${art.title}`}
                            className="p-2 rounded-lg text-[#5C554C] hover:bg-[#F3EFE6] hover:text-[#141312]"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          <Link
                            to={`/add-artwork?edit=${art.id}`}
                            aria-label={`Edit ${art.title}`}
                            className="p-2 rounded-lg text-[#5C554C] hover:bg-[#F3EFE6] hover:text-[#141312]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(art.id)}
                            aria-label={`Remove ${art.title}`}
                            className="p-2 rounded-lg text-[#5C554C] hover:bg-[#FBECE9] hover:text-[#992E24]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop / Tablet Scrollable Table */}
              <div className="hidden md:block bg-white border border-[#E6DFD3] rounded-2xl overflow-hidden overflow-x-auto artverse-scroll">
                <table className="w-full min-w-[680px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E6DFD3] bg-[#FAF8F3] text-xs font-medium text-[#6B655E]">
                      <th className="py-4 px-5">Artwork</th>
                      <th className="py-4 px-4">Category</th>
                      <th className="py-4 px-4">Asking Price</th>
                      <th className="py-4 px-4">Sale Mode</th>
                      <th className="py-4 px-4">Status</th>
                      <th className="py-4 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE6DA] text-sm">
                    <AnimatePresence initial={false}>
                      {managedListings.map((art) => (
                        <motion.tr
                          key={art.id}
                          layout
                          initial={shouldReduceMotion ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
                          transition={{ duration: 0.18, ease: EASE_OUT }}
                          className="hover:bg-[#FAF8F3]/80 transition-colors"
                        >
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3.5">
                              <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#E6DFD3] shrink-0">
                                <ArtworkImage imageKey={art.imageKey} alt={art.title} />
                              </div>
                              <div>
                                <Link
                                  to={`/artwork/${art.id}`}
                                  className="font-serif text-lg font-semibold text-[#141312] hover:text-[#B38B40] transition-colors"
                                >
                                  {art.title}
                                </Link>
                                <p className="text-xs text-[#7A7267] tabular-nums">
                                  {art.dimensions} · {art.year}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-xs text-[#5C554C]">
                            {formatCategoryLabel(art.category)}
                          </td>
                          <td className="py-4 px-4 font-mono text-sm text-[#141312] tabular-nums whitespace-nowrap">
                            {formatMoney(art.price, art.currency)} {art.currency}
                          </td>
                          <td className="py-4 px-4 text-xs text-[#5C554C]">
                            {formatSaleModeLabel(art.saleMode)}
                          </td>
                          <td className="py-4 px-4 text-xs text-[#141312]">
                            {formatAvailabilityLabel(art.availability)}
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            {confirmDeleteId === art.id ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={deletingId === art.id}
                                  onClick={() => handleConfirmDelete(art.id)}
                                  className="px-3 py-1.5 text-xs font-medium bg-[#992E24] text-white rounded-lg hover:bg-[#7D241C] transition-colors"
                                >
                                  {deletingId === art.id ? 'Removing...' : 'Confirm Remove'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1.5 text-xs text-[#5C554C] hover:text-[#141312]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <Link
                                  to={`/artwork/${art.id}`}
                                  aria-label={`View ${art.title}`}
                                  className="p-2 rounded-lg text-[#5C554C] hover:bg-[#F3EFE6] hover:text-[#141312] transition-colors"
                                >
                                  <Eye className="w-4 h-4" />
                                </Link>
                                <Link
                                  to={`/add-artwork?edit=${art.id}`}
                                  aria-label={`Edit ${art.title}`}
                                  className="p-2 rounded-lg text-[#5C554C] hover:bg-[#F3EFE6] hover:text-[#141312] transition-colors"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(art.id)}
                                  aria-label={`Remove ${art.title}`}
                                  className="p-2 rounded-lg text-[#5C554C] hover:bg-[#FBECE9] hover:text-[#992E24] transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
        )}

        {role === 'artist' && <MyClassesSection />}

        {role === 'artist' && (
          <section className="space-y-5 rounded-2xl border border-[#E6DFD3] bg-white p-6 sm:p-8">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#8C6828]">My Artist CV</p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#141312]">
                  Professional profile & submission
                </h2>
              </div>
              {artistCv && (
                <span className="rounded-full bg-[#FAF8F3] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8C6828]">
                  {ARTIST_CV_STATUS_LABELS[artistCv.status]}
                </span>
              )}
            </div>

            {!cvFormOpen && (
              <div className="rounded-xl border border-dashed border-[#D8D0C1] bg-[#FAF8F3] p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm text-[#3B352F]">
                      {artistCv
                        ? 'Your CV is ready to be updated or refined before the next submission.'
                        : 'Create your artist CV to showcase your biography, statement, experience, and portfolio highlights.'}
                    </p>
                    {artistCv && (
                      <p className="mt-2 text-xs uppercase tracking-[0.14em] text-[#8C6828]">
                        {ARTIST_CV_STATUS_LABELS[artistCv.status]}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCvFormToggle(true)}
                    className="rounded-xl bg-[#B38B40] px-4 py-2.5 text-xs font-medium text-[#141312] transition hover:bg-[#C69D4E]"
                  >
                    {artistCv ? 'Update CV' : 'Create CV'}
                  </button>
                </div>
              </div>
            )}

            {artistCv?.status === 'pending' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Your CV is currently under review and cannot be edited until the administrator resolves it.
              </div>
            )}

            {artistCv?.status === 'rejected' && artistCv.adminFeedback && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                <p className="font-semibold">Administrator feedback</p>
                <p className="mt-1 whitespace-pre-wrap">{artistCv.adminFeedback}</p>
              </div>
            )}

            {cvNotice && (
              <div className="rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#3B352F]">
                {cvNotice}
              </div>
            )}

            {cvErrors.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <ul className="list-disc space-y-1 pl-6">
                  {cvErrors.map((error) => <li key={error}>{error}</li>)}
                </ul>
              </div>
            )}

            {cvFormOpen && (
              <>
                <div className="grid gap-5 lg:grid-cols-2">
                  <textarea
                    value={cvDraft.biography ?? ''}
                    onChange={(event) => handleCvFieldChange('biography', event.target.value)}
                    disabled={artistCv?.status === 'pending'}
                    placeholder="Artist biography: a professional introduction to your practice, background, and artistic journey"
                    className="min-h-32 rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#141312] outline-none transition focus:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <textarea
                    value={cvDraft.artisticStatement ?? ''}
                    onChange={(event) => handleCvFieldChange('artisticStatement', event.target.value)}
                    disabled={artistCv?.status === 'pending'}
                    placeholder="Artistic statement: describe your philosophy, inspiration, and artistic vision"
                    className="min-h-32 rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#141312] outline-none transition focus:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <textarea
                    value={cvDraft.education ?? ''}
                    onChange={(event) => handleCvFieldChange('education', event.target.value)}
                    disabled={artistCv?.status === 'pending'}
                    placeholder="Education and training"
                    className="min-h-32 rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#141312] outline-none transition focus:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <textarea
                    value={cvDraft.experience ?? ''}
                    onChange={(event) => handleCvFieldChange('experience', event.target.value)}
                    disabled={artistCv?.status === 'pending'}
                    placeholder="Artistic experience"
                    className="min-h-32 rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#141312] outline-none transition focus:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <textarea
                    value={cvDraft.exhibitions ?? ''}
                    onChange={(event) => handleCvFieldChange('exhibitions', event.target.value)}
                    disabled={artistCv?.status === 'pending'}
                    placeholder="Exhibitions: names, venues, and dates"
                    className="min-h-32 rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#141312] outline-none transition focus:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <textarea
                    value={cvDraft.awards ?? ''}
                    onChange={(event) => handleCvFieldChange('awards', event.target.value)}
                    disabled={artistCv?.status === 'pending'}
                    placeholder="Awards and recognition"
                    className="min-h-32 rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#141312] outline-none transition focus:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <textarea
                    value={cvDraft.specialisation ?? ''}
                    onChange={(event) => handleCvFieldChange('specialisation', event.target.value)}
                    disabled={artistCv?.status === 'pending'}
                    placeholder="Artistic specialisation"
                    className="min-h-32 rounded-xl border border-[#D8D0C1] bg-[#FAF8F3] p-3 text-sm text-[#141312] outline-none transition focus:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60 lg:col-span-2"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleCvFormToggle(false)}
                    className="rounded-xl border border-[#D8D0C1] bg-white px-4 py-2.5 text-xs font-medium text-[#141312] transition hover:border-[#B38B40]"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveCv(false)}
                    disabled={cvSaving || artistCv?.status === 'pending'}
                    className="rounded-xl border border-[#D8D0C1] bg-white px-4 py-2.5 text-xs font-medium text-[#141312] transition hover:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {cvSaving ? 'Saving...' : 'Save as Draft'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveCv(true)}
                    disabled={cvSubmitting || artistCv?.status === 'pending'}
                    className="rounded-xl bg-[#B38B40] px-4 py-2.5 text-xs font-medium text-[#141312] transition hover:bg-[#C69D4E] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {cvSubmitting ? 'Submitting...' : 'Submit for Approval'}
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {/* Role-specific activity and saved artworks */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="bg-white border border-[#E6DFD3] rounded-2xl p-6 sm:p-7 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-semibold text-[#141312]">
                {role === 'artist'
                  ? 'Recent Collector Offers'
                  : role === 'collector'
                    ? 'Purchase Requests & Notifications'
                    : 'Explore the Community'}
              </h2>
              <Link
                to={role === 'artist' ? '/messages' : role === 'collector' ? '/collection' : '/community'}
                className="text-xs font-medium text-[#8C6828] hover:text-[#141312] transition-colors whitespace-nowrap"
              >
                {role === 'artist'
                  ? 'Open Negotiation Desk →'
                  : role === 'collector'
                    ? 'My Purchases →'
                    : 'Open Community →'}
              </Link>
            </div>

            {role === 'artist' ? incomingOffers.length === 0 ? (
              <p className="text-sm text-[#6B655E]">No collector offers recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#ECE6DA]">
                {incomingOffers.slice(0, 4).map((offer) => {
                  const art = getArtworkById(offer.artworkId);
                  const sender = getProfileById(offer.senderId);
                  return (
                    <div
                      key={offer.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-serif text-lg font-semibold text-[#141312] truncate">
                          {art?.title || 'Artwork'}
                        </p>
                        <p className="text-xs text-[#6B655E]">
                          From {sender?.fullName} · {formatOfferStatusLabel(offer.status)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-medium text-[#141312] tabular-nums">
                          {formatMoney(offer.amount, offer.currency)} {offer.currency}
                        </p>
                        <Link
                          to={`/messages?conv=${offer.conversationId}`}
                          className="text-xs font-medium text-[#8C6828] hover:text-[#141312] transition-colors"
                        >
                          Respond →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : role === 'collector' ? (
              <div className="space-y-5">
                {purchaseRequestError && (
                  <p role="alert" className="rounded-lg border border-red-300/40 bg-red-50 px-3 py-2 text-xs text-[#992E24]">
                    {purchaseRequestError}
                  </p>
                )}
                <div>
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A7267]">
                    Recent requests
                  </h3>
                  {purchaseRequests.length === 0 ? (
                    <p className="mt-2 text-sm text-[#6B655E]">Your submitted requests and their decisions will appear here.</p>
                  ) : (
                    <div className="mt-2 divide-y divide-[#ECE6DA]">
                      {purchaseRequests.slice(0, 4).map((request) => (
                        <div key={request.id} className="flex items-center justify-between gap-3 py-3 first:pt-1">
                          <div className="flex min-w-0 items-center gap-3">
                            {request.artworkImage && (
                              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#E6DFD3]">
                                <ArtworkImage imageKey={request.artworkImage} alt={request.artworkTitle} className="h-full w-full object-cover" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-serif text-base font-semibold text-[#141312]">{request.artworkTitle}</p>
                              <p className="text-xs capitalize text-[#6B655E]">
                                {request.status} · {formatMoney(request.amount, request.currency)}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 text-[10px] text-[#7A7267]">{formatShortDate(request.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="border-t border-[#ECE6DA] pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A7267]">
                      <Bell className="h-3.5 w-3.5" />
                      Notifications
                    </h3>
                    <span className="text-[10px] text-[#7A7267]">
                      {notifications.filter((notification) => !notification.isRead).length} unread
                    </span>
                  </div>
                  {notificationError && (
                    <p role="alert" className="mt-2 text-xs text-[#992E24]">{notificationError}</p>
                  )}
                  {notificationActionError && (
                    <p role="alert" className="mt-2 text-xs text-[#992E24]">{notificationActionError}</p>
                  )}
                  {notifications.length === 0 ? (
                    <p className="mt-2 text-sm text-[#6B655E]">Purchase updates will appear here.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {notifications.slice(0, 4).map((notification) => (
                        <div key={notification.id} className={`flex items-start gap-2 rounded-lg p-2.5 ${notification.isRead ? 'bg-[#FAF8F3]' : 'bg-[#F5EFE2]'}`}>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[#302B25]">{notification.title}</p>
                            <p className="mt-0.5 text-xs leading-relaxed text-[#6B655E]">{notification.body}</p>
                            <p className="mt-1 text-[10px] text-[#8A8175]">{formatShortDate(notification.createdAt)}</p>
                          </div>
                          {!notification.isRead && (
                            <button
                              type="button"
                              aria-label={`Mark ${notification.title} as read`}
                              onClick={() => void handleMarkNotificationRead(notification.id)}
                              className="shrink-0 rounded-md p-1.5 text-[#8C6828] hover:bg-white"
                            >
                              <CheckCheck className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-[#6B655E]">
                Browse community stories and artist dispatches, or discover studios to follow.
              </p>
            )}
          </motion.div>

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.25, delay: 0.05, ease: EASE_OUT }}
            className="bg-white border border-[#E6DFD3] rounded-2xl p-6 sm:p-7 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-semibold text-[#141312]">
                {role === 'collector' ? 'Saved Artwork' : 'Saved Artwork Shortlist'}
              </h2>
              <div className="flex items-center gap-3">
                {role === 'collector' && (
                  <Link
                    to="/collection"
                    className="text-xs font-medium text-[#8C6828] hover:text-[#141312] transition-colors whitespace-nowrap"
                  >
                    Purchase history
                  </Link>
                )}
                <Link
                  to="/gallery"
                  className="text-xs font-medium text-[#8C6828] hover:text-[#141312] transition-colors whitespace-nowrap"
                >
                  Explore Gallery →
                </Link>
              </div>
            </div>

            {savedWorks.length === 0 ? (
              <p className="text-sm text-[#6B655E]">
                Save artworks from the gallery to compare works and track availability.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE6DA]">
                {savedWorks.slice(0, 4).map((work) => (
                  <div
                    key={work.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E6DFD3] shrink-0">
                        <ArtworkImage imageKey={work.imageKey} alt={work.title} />
                      </div>
                      <div className="min-w-0">
                        <Link
                          to={`/artwork/${work.id}`}
                          className="font-serif text-lg font-semibold text-[#141312] hover:text-[#B38B40] transition-colors block truncate"
                        >
                          {work.title}
                        </Link>
                        <p className="text-xs text-[#7A7267] truncate">
                          {work.medium}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm text-[#141312] tabular-nums shrink-0">
                      {formatMoney(work.price, work.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </section>

        {role === 'collector' && (
          <section className="space-y-5">
            <div className="flex items-end justify-between gap-4 border-b border-[#E6DFD3] pb-4">
              <div>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#141312]">
                  My Purchases
                </h2>
                <p className="mt-1 text-xs text-[#6B655E]">
                  Approved artworks and their current payment and delivery stages.
                </p>
              </div>
              <Link
                to="/collection"
                className="text-xs font-medium text-[#8C6828] hover:text-[#141312] transition-colors whitespace-nowrap"
              >
                View all purchases →
              </Link>
            </div>
            {purchases.length === 0 ? (
              <div className="rounded-2xl border border-[#E6DFD3] bg-white p-6 text-sm text-[#6B655E]">
                Approved purchase requests will appear here.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {purchases.slice(0, 3).map((purchase) => {
                  const artwork = purchaseArtworks.find((item) => item.id === purchase.artworkId);
                  const artist = artwork ? getProfileById(artwork.artistId) : undefined;
                  return (
                    <article key={purchase.id} className="flex gap-3 rounded-2xl border border-[#E6DFD3] bg-white p-4">
                      {artwork ? (
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E6DFD3]">
                          <ArtworkImage imageKey={artwork.imageKey} alt={artwork.title} className="h-full w-full object-cover" />
                        </div>
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#F3EFE6] text-[#8C6828]">
                          <PackageCheck className="h-6 w-6" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        {artwork ? (
                          <Link to={`/artwork/${artwork.id}`} className="block truncate font-serif text-base font-semibold text-[#141312] hover:text-[#B38B40]">
                            {artwork.title}
                          </Link>
                        ) : (
                          <p className="truncate font-serif text-base font-semibold text-[#141312]">Purchased artwork</p>
                        )}
                        <p className="mt-0.5 truncate text-xs text-[#6B655E]">
                          {artist?.fullName || 'Artist'}{artwork ? ` · ${formatCategoryLabel(artwork.category)}` : ''}
                        </p>
                        <p className="mt-1 font-mono text-sm font-medium text-[#141312]">
                          {formatMoney(purchase.purchasePrice, purchase.currency)}
                        </p>
                        <p className="mt-1 text-[10px] capitalize text-[#6B655E]">
                          Approved · Payment {purchase.paymentStatus} · Delivery {purchase.deliveryStatus}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {profilePhotoCropFile && (
        <ImageCropDialog
          file={profilePhotoCropFile}
          title="Frame your profile photo"
          defaultFormatId="square"
          circular
          formatOptions={[
            { id: 'square', label: 'Square', ratio: 1 },
            { id: 'original', label: 'Original', ratio: null },
          ]}
          onCancel={() => setProfilePhotoCropFile(null)}
          onUseOriginal={(file) => {
            setProfilePhotoCropFile(null);
            void readFileAsDataUrl(file).then((dataUrl) => void uploadProfilePhoto(dataUrl));
          }}
          onApply={(result) => {
            setProfilePhotoCropFile(null);
            void uploadProfilePhoto(result.dataUrl);
          }}
        />
      )}
    </div>
  );
};
