import { Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

function VkIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M15.684 0H8.316C1.592 0 0 1.592 0 8.316v7.368C0 22.408 1.592 24 8.316 24h7.368C22.408 24 24 22.408 24 15.684V8.316C24 1.592 22.408 0 15.684 0zm3.69 17.123h-1.744c-.66 0-.864-.525-2.05-1.727-1.033-1-1.49-1.135-1.744-1.135-.356 0-.458.102-.458.593v1.575c0 .424-.135.678-1.253.678-1.846 0-3.896-1.118-5.335-3.202C4.624 10.857 4.03 8.57 4.03 8.096c0-.254.102-.491.593-.491h1.744c.44 0 .61.203.78.678.863 2.49 2.303 4.675 2.896 4.675.22 0 .322-.102.322-.66V9.721c-.068-1.186-.695-1.287-.695-1.71 0-.204.17-.407.44-.407h2.744c.373 0 .508.203.508.643v3.473c0 .372.17.508.271.508.22 0 .407-.136.813-.542 1.254-1.406 2.151-3.574 2.151-3.574.119-.254.322-.491.763-.491h1.744c.525 0 .644.27.525.643-.22 1.017-2.354 4.031-2.354 4.031-.186.305-.254.44 0 .78.186.254.796.779 1.203 1.253.745.847 1.32 1.558 1.473 2.05.17.49-.085.744-.576.744z" />
    </svg>
  );
}

function TelegramIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.479.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

const YEAR = new Date().getFullYear();

export function Footer() {
  const t = useTranslations('footer');

  return (
    <footer className="border-t border-neutral-200 bg-neutral-50">
      <div className="container-content py-10">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: About */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-neutral-500">
              {t('column.aboutTitle')}
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/about"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.about')}
                </Link>
              </li>
              <li>
                <Link
                  href="/rules"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.rules')}
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.privacy')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Categories */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-neutral-500">
              {t('column.categoriesTitle')}
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/search?categoryId=clw1catnewcarsfixedid01234"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.newCars')}
                </Link>
              </li>
              <li>
                <Link
                  href="/search?categoryId=jyox2e5d7rdl5wvhgnyeind6"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.usedCars')}
                </Link>
              </li>
              <li>
                <Link
                  href="/parts"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.parts')}
                </Link>
              </li>
              <li>
                <Link
                  href="/search?categoryId=dkmmr78huj9g98fvqux82pbk"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.dismantling')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Cities */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-neutral-500">
              {t('column.citiesTitle')}
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/search?regionIso=RU-DA"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  Махачкала
                </Link>
              </li>
              <li>
                <Link
                  href="/search?regionIso=RU-DA"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  Каспийск
                </Link>
              </li>
              <li>
                <Link
                  href="/search?regionIso=RU-DA"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  Дербент
                </Link>
              </li>
              <li>
                <Link
                  href="/search?regionIso=RU-DA"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  Хасавюрт
                </Link>
              </li>
              <li>
                <Link
                  href="/search?regionIso=RU-DA"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  Буйнакск
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Contacts */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-neutral-500">
              {t('column.contactsTitle')}
            </h3>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-2 text-neutral-600">
                <Mail className="h-4 w-4 shrink-0 text-brand-red-500" aria-hidden />
                <a
                  href="mailto:avto05@3k.su"
                  className="transition-colors hover:text-brand-red-500"
                >
                  avto05@3k.su
                </a>
              </li>
              <li className="flex items-center gap-2 text-neutral-600">
                <Phone className="h-4 w-4 shrink-0 text-brand-red-500" aria-hidden />
                <a href="tel:+78722000000" className="transition-colors hover:text-brand-red-500">
                  +7 (8722) 00-00-00
                </a>
              </li>
              <li className="flex items-start gap-2 text-neutral-600">
                <MapPin className="h-4 w-4 shrink-0 text-brand-red-500" aria-hidden />
                <span>
                  г. Махачкала
                  <br />
                  ул. Расула Гамзатова, 15
                </span>
              </li>
            </ul>
            <div className="mt-4 flex gap-3">
              <a
                href="https://vk.com/avto05"
                target="_blank"
                rel="noopener noreferrer"
                className="text-neutral-500 transition-colors hover:text-brand-red-500"
                aria-label="VK"
              >
                <VkIcon className="h-5 w-5" />
              </a>
              <a
                href="https://t.me/avto05"
                target="_blank"
                rel="noopener noreferrer"
                className="text-neutral-500 transition-colors hover:text-brand-red-500"
                aria-label="Telegram"
              >
                <TelegramIcon className="h-5 w-5" />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-neutral-200 pt-6 sm:flex-row">
          <p className="text-sm text-neutral-500">© {YEAR} Avto05.ru</p>
          <nav aria-label="footer">
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <li>
                <Link
                  href="/legal/cookies"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.cookies')}
                </Link>
              </li>
              <li>
                <Link
                  href="/contacts"
                  className="text-neutral-600 transition-colors hover:text-brand-red-500"
                >
                  {t('links.contacts')}
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
