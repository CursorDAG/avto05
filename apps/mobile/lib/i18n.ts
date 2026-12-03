// TODO M2: заменить на полноценный i18n-фреймворк (react-intl/i18next),
// сейчас держим RU-строки централизованно для будущей миграции на ключи.

export const t = {
  auth: {
    login: {
      title: 'Вход в Avto05',
      subtitle: 'Введите email и пароль вашего аккаунта.',
      emailLabel: 'Email',
      emailPlaceholder: 'you@example.com',
      passwordLabel: 'Пароль',
      passwordPlaceholder: '••••••••',
      submit: 'Войти',
      genericError: 'Ошибка входа',
      noAccount: 'Нет аккаунта?',
      registerLink: 'Зарегистрироваться',
      forgotLink: 'Забыли пароль?',
    },
    register: {
      title: 'Регистрация',
      subtitle: 'Создайте аккаунт, чтобы публиковать объявления.',
      nameLabel: 'Имя',
      namePlaceholder: 'Как к вам обращаться',
      emailLabel: 'Email',
      emailPlaceholder: 'you@example.com',
      passwordLabel: 'Пароль',
      passwordPlaceholder: 'Минимум 8 символов',
      confirmPasswordLabel: 'Повторите пароль',
      confirmPasswordPlaceholder: 'Повторите пароль',
      passwordsMismatch: 'Пароли не совпадают',
      submit: 'Зарегистрироваться',
      genericError: 'Не удалось зарегистрироваться',
      haveAccount: 'Уже есть аккаунт?',
      loginLink: 'Войти',
    },
    forgot: {
      title: 'Восстановление пароля',
      subtitle: 'Укажите email — отправим ссылку для сброса.',
      emailLabel: 'Email',
      emailPlaceholder: 'you@example.com',
      submit: 'Отправить ссылку',
      genericError: 'Не удалось отправить письмо',
      successTitle: 'Письмо отправлено',
      successText: (email: string) => `Письмо отправлено на ${email}. Проверьте почту.`,
      backToLogin: 'Вернуться ко входу',
    },
    registered: {
      title: 'Аккаунт создан',
      text: (email: string) =>
        `Мы отправили письмо на ${email} — перейдите по ссылке, чтобы подтвердить почту.`,
      toLogin: 'Войти',
    },
    captcha: {
      title: 'Проверка безопасности',
      hint: 'Сдвиньте ползунок, чтобы фрагмент встал в вырез такой же формы.',
      sliderLabel: 'Положение фрагмента пазла',
      refresh: 'Показать другую картинку',
      loading: 'Загружаем картинку…',
      idle: 'Потяните ползунок вправо',
      dragging: 'Отпустите, когда фрагмент встанет на место',
      settling: 'Проверим, когда фрагмент остановится',
      checking: 'Проверяем…',
      valid: 'Проверка пройдена',
      invalid: 'Не совпало. Загружаем новую картинку',
      failed: 'Проверка недоступна. Обновите её',
      locked: (seconds: number) => {
        const minutes = Math.floor(seconds / 60);
        const rest = String(seconds % 60).padStart(2, '0');
        const wait = minutes > 0 ? `${minutes} мин ${rest} с` : `${seconds} с`;
        return `Слишком много попыток. Повторите через ${wait}`;
      },
    },
  },
  me: {
    logout: 'Выйти',
    rating: (rating: number, reviews: number) =>
      `Рейтинг ${rating.toFixed(1)} · ${reviews} отзыв${pluralReviews(reviews)}`,
    noName: 'Профиль',
  },
  chat: {
    listTitle: 'Сообщения',
    emptyTitle: 'Нет переписок',
    emptyText: 'Напишите продавцу со страницы объявления.',
    inputPlaceholder: 'Напишите сообщение…',
    send: 'Отправить',
    typing: 'печатает…',
    loadingMore: 'Загружаем…',
    relative: relativeTime,
    unread: (n: number) => (n > 99 ? '99+' : String(n)),
    loadError: 'Не удалось загрузить сообщения',
    sendError: 'Не удалось отправить',
    anonymous: 'Пользователь',
  },
  settings: {
    notificationsTitle: 'Уведомления',
    notificationsSubtitle: 'Выберите, о чём приложение будет вам сообщать.',
    loading: 'Загружаем настройки…',
    loadError: 'Не удалось загрузить настройки',
    saveError: 'Не удалось сохранить',
    retry: 'Повторить',
    indexTitle: 'Настройки',
    notificationsLink: 'Уведомления',
    appearanceLink: 'Внешний вид',
  },
  appearance: {
    title: 'Внешний вид',
    subtitle: 'Выберите тему оформления приложения.',
    saveError: 'Не удалось сохранить настройку',
  },
  theme: {
    light: 'Светлая',
    dark: 'Тёмная',
    system: 'Системная',
  },
  notifications: {
    channels: {
      push: 'Push-уведомления',
      email: 'Email',
      telegram: 'Telegram',
      sms: 'SMS',
    },
    events: {
      NEW_MESSAGE: 'Новые сообщения в чате',
      NEW_RESPONSE: 'Отклики на объявление',
      LISTING_APPROVED: 'Объявление одобрено',
      LISTING_REJECTED: 'Объявление отклонено',
      PAYMENT_SUCCESS: 'Продвижение объявления',
      ORDER_FAILED: 'Ошибка оплаты',
      EMAIL_VERIFY: 'Подтверждение email',
      NEW_REVIEW: 'Новые отзывы',
    },
  },
  post: {
    tabTitle: 'Разместить',
    stepLabel: (current: number, total: number) => `Шаг ${current} из ${total}`,
    next: 'Далее',
    back: 'Назад',
    cancel: 'Отмена',
    saveDraft: 'Сохранить черновик',
    discard: 'Удалить черновик',
    discardConfirm: 'Удалить черновик объявления?',
    basics: {
      title: 'Что продаёте?',
      brandLabel: 'Марка',
      brandPlaceholder: 'Выберите марку',
      modelLabel: 'Модель',
      modelPlaceholder: 'Выберите модель',
      yearLabel: 'Год выпуска',
      yearPlaceholder: '2018',
      yearError: 'Год от 1900 до 2100',
      brandRequired: 'Выберите марку',
      modelRequired: 'Выберите модель',
    },
    details: {
      title: 'Характеристики',
      mileageLabel: 'Пробег, км',
      bodyTypeLabel: 'Тип кузова',
      fuelTypeLabel: 'Топливо',
      transmissionLabel: 'Коробка',
      driveLabel: 'Привод',
      engineVolumeLabel: 'Объём двигателя, л',
      enginePowerLabel: 'Мощность, л.с.',
      colorLabel: 'Цвет',
      conditionLabel: 'Состояние',
    },
    photos: {
      title: 'Фотографии',
      hint: 'До 30 фото. Первая — главная.',
      addButton: 'Добавить фото',
      sourceCamera: 'Камера',
      sourceGallery: 'Галерея',
      sourceCancel: 'Отмена',
      removeConfirm: 'Удалить фото?',
      remove: 'Удалить',
      retry: 'Повторить',
      mainBadge: 'Главная',
      empty: 'Пока нет фото',
      permissionDeniedTitle: 'Нет доступа',
      permissionDeniedText: 'Разрешите доступ к камере и галерее в настройках.',
      permissionOpenSettings: 'Открыть настройки',
      max: 'Достигнут лимит 30 фото',
    },
    description: {
      title: 'Описание и цена',
      titleLabel: 'Заголовок',
      titlePlaceholder: 'Например: Toyota Camry 2018, идеальное состояние',
      descriptionLabel: 'Описание',
      descriptionPlaceholder: 'Расскажите о машине: комплектация, обслуживание, торг.',
      priceLabel: 'Цена, ₽',
      pricePlaceholder: '1500000',
      negotiableLabel: 'Торг уместен',
      exchangeLabel: 'Возможен обмен',
      contactPhoneLabel: 'Телефон для связи (необязательно)',
      contactPhonePlaceholder: '+7 (900) 000-00-00',
    },
    preview: {
      title: 'Проверьте и опубликуйте',
      submit: 'Опубликовать',
      submitting: 'Публикуем…',
      progress: (uploaded: number, total: number) => `Загрузка фото ${uploaded} / ${total}`,
      retry: 'Повторить',
      successHint: 'Объявление отправлено на модерацию',
    },
    errors: {
      generic: 'Что-то пошло не так',
      uploadFailed: 'Часть фото не загрузилась',
      submitFailed: 'Не удалось отправить',
      phoneRequired: 'Подтвердите телефон в профиле',
      networkError: 'Проблемы с сетью',
    },
  },
} as const;

function relativeTime(iso: string | null): string {
  if (!iso) return '';
  const t0 = new Date(iso).getTime();
  if (Number.isNaN(t0)) return '';
  const diff = Math.max(0, Date.now() - t0);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин. назад`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} ч. назад`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} дн. назад`;
  return new Date(iso).toLocaleDateString('ru-RU');
}

function pluralReviews(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return '';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'а';
  return 'ов';
}
