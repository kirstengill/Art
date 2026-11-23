import React from 'react';
import { Link } from 'react-router-dom';
import { FaInstagram, FaTiktok, FaWhatsapp } from 'react-icons/fa6';
import { useArtVerse } from '../../context/ArtVerseContext';
import { dashboardPathForRole } from '../../utils/roleRoutes';

const HELPLINE_LINKS = [
  {
    label: 'WhatsApp',
    href: import.meta.env.VITE_HELPLINE_WHATSAPP_URL || 'https://wa.me/256760795175',
    icon: FaWhatsapp,
    domains: ['wa.me', 'whatsapp.com'],
  },
  {
    label: 'TikTok',
    href: import.meta.env.VITE_HELPLINE_TIKTOK_URL || 'https://www.tiktok.com/@louvre_singa',
    icon: FaTiktok,
    domains: ['tiktok.com'],
  },
  {
    label: 'Instagram',
    href: import.meta.env.VITE_HELPLINE_INSTAGRAM_URL || 'https://www.instagram.com/anthony_rays/',
    icon: FaInstagram,
    domains: ['instagram.com'],
  },
].flatMap(({ href, domains, ...link }) => {
  if (!href) return [];
  try {
    const url = new URL(href);
    const isApprovedHost = domains.some(
      (domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`)
    );
    return url.protocol === 'https:' && isApprovedHost ? [{ ...link, href }] : [];
  } catch {
    return [];
  }
});

export const Footer: React.FC = () => {
  const { currentUser } = useArtVerse();
  // Signed-in members land on their dashboard; the home page stays public-only.
  const brandDestination = currentUser ? dashboardPathForRole(currentUser.role) : '/';
  return (
    <footer className="bg-[#F3EFE6] border-t border-[#E6DFD3] text-[#5C554C]">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-10 border-b border-[#E6DFD3]">
          <div className="md:col-span-2 space-y-3">
            <Link
              to={brandDestination}
              className="font-serif text-2xl font-semibold text-[#141312] tracking-wide inline-block hover:text-[#B38B40] transition-colors"
            >
              Louvre Singa
            </Link>
            <p className="text-sm leading-relaxed max-w-md text-[#5C554C]">
              A digital fine-art gallery and collector community connecting
              independent ateliers, private collectors, and curatorial voices.
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-serif text-base font-semibold text-[#141312]">
              Collecting & Exhibition
            </h3>
            <ul className="space-y-2">
              <li>
                <Link to="/about" className="hover:text-[#141312] transition-colors">
                  About Louvre Singa
                </Link>
              </li>
              <li>
                <Link to="/exhibitions" className="hover:text-[#141312] transition-colors">
                  Exhibitions
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-[#141312] transition-colors">
                  Artwork Gallery
                </Link>
              </li>
              <li>
                <Link to="/artists" className="hover:text-[#141312] transition-colors">
                  Represented & Studio Artists
                </Link>
              </li>
              <li>
                <Link to="/community" className="hover:text-[#141312] transition-colors">
                  Studio Journal & Feed
                </Link>
              </li>
              <li>
                <Link to="/messages" className="hover:text-[#141312] transition-colors">
                  Private Negotiations
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-serif text-base font-semibold text-[#141312]">
              Your Louvre Singa Account
            </h3>
            <ul className="space-y-2">
              <li>
                <Link to="/dashboard" className="hover:text-[#141312] transition-colors">
                  Member Dashboard
                </Link>
              </li>
              <li>
                <Link
                  to="/add-artwork"
                  className="hover:text-[#141312] transition-colors"
                >
                  Publish New Artwork
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#141312] transition-colors">
                  Member Sign In
                </Link>
              </li>
              <li>
                <Link to="/signup" className="hover:text-[#141312] transition-colors">
                  Create Membership Account
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-serif text-base font-semibold text-[#141312]">
              Helpline
            </h3>
            <p className="text-xs leading-relaxed">
              Connect with Louvre Singa through our configured social channels.
            </p>
            <div className="flex flex-wrap gap-2 ">
              {/* {HELPLINE_LINKS.map(({ label, href, icon: Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open Louvre Singa on ${label}`}
                  title={label}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D8D0C1] text-[#5C554C] transition-colors hover:border-[#B38B40] hover:bg-white hover:text-[#141312] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B38B40]"
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </a>
              ))} */}
               <a
                  key="WhatsApp"
                  href="https://wa.me/256757339658"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open Louvre Singa on WhatsApp"
                  title="WhatsApp"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D8D0C1] text-[#5C554C] transition-colors hover:border-[#B38B40] hover:bg-white hover:text-[#141312] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B38B40]"
                >
                  <FaWhatsapp aria-hidden="true" className="h-4 w-4"  size={25}/>
                </a>
                <a
                  key="tiktok"
                  href="https://www.tiktok.com/@louvre_singa"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open Louvre Singa on TikTok"
                  title="TikTok"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D8D0C1] text-[#5C554C] transition-colors hover:border-[#B38B40] hover:bg-white hover:text-[#141312] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B38B40]"
                >
                  <FaTiktok aria-hidden="true" className="h-4 w-4"  size={25}/>
                </a>
                <a
                  key="instagram"
                  href="https://www.instagram.com/lou.vresinga/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open Louvre Singa on Instagram"
                  title="Instagram"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D8D0C1] text-[#5C554C] transition-colors hover:border-[#B38B40] hover:bg-white hover:text-[#141312] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B38B40]"
                >
                  <FaInstagram aria-hidden="true" className="h-4 w-4"  size={25}/>
                </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#7A7267]">
          <p>© {new Date().getFullYear()} Louvre Singa Fine Art Platform. All rights reserved.</p>
          <p>Entebbe . Kampala . Uganda</p>
        </div>
      </div>
    </footer>
  );
};
