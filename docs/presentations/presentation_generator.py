#!/usr/bin/env python3
"""
Генератор PDF-презентации для проекта Avto05.ru
Создает подробную техническую документацию с диаграммами и схемами
"""

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle,
    Image as RLImage, KeepTogether
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Circle
from reportlab.graphics import renderPDF
import os
from datetime import datetime

class Avto05Presentation:
    def __init__(self):
        self.filename = f"Avto05_Technical_Overview_{datetime.now().strftime('%Y%m%d')}.pdf"
        self.doc = SimpleDocTemplate(
            self.filename,
            pagesize=A4,
            rightMargin=2*cm,
            leftMargin=2*cm,
            topMargin=2*cm,
            bottomMargin=2*cm
        )
        self.story = []
        self.styles = getSampleStyleSheet()
        self._setup_custom_styles()

    def _setup_custom_styles(self):
        """Настройка пользовательских стилей"""
        # Заголовок презентации
        self.styles.add(ParagraphStyle(
            name='CustomTitle',
            parent=self.styles['Title'],
            fontSize=24,
            textColor=colors.HexColor('#E11D2B'),
            spaceAfter=30,
            alignment=TA_CENTER,
            fontName='Helvetica-Bold'
        ))

        # Заголовок раздела
        self.styles.add(ParagraphStyle(
            name='SectionHeader',
            parent=self.styles['Heading1'],
            fontSize=18,
            textColor=colors.HexColor('#E11D2B'),
            spaceBefore=20,
            spaceAfter=12,
            fontName='Helvetica-Bold'
        ))

        # Подзаголовок
        self.styles.add(ParagraphStyle(
            name='SubHeader',
            parent=self.styles['Heading2'],
            fontSize=14,
            textColor=colors.HexColor('#1A1A1A'),
            spaceBefore=12,
            spaceAfter=8,
            fontName='Helvetica-Bold'
        ))

        # Обычный текст
        self.styles.add(ParagraphStyle(
            name='CustomBody',
            parent=self.styles['BodyText'],
            fontSize=10,
            leading=14,
            alignment=TA_JUSTIFY,
            fontName='Helvetica'
        ))

        # Код/техническая информация
        self.styles.add(ParagraphStyle(
            name='CodeBlock',
            parent=self.styles['Code'],
            fontSize=9,
            fontName='Courier',
            textColor=colors.HexColor('#334155'),
            leftIndent=20,
            spaceAfter=10
        ))

        # Важное примечание
        self.styles.add(ParagraphStyle(
            name='Important',
            parent=self.styles['BodyText'],
            fontSize=10,
            textColor=colors.HexColor('#C8121F'),
            leftIndent=10,
            fontName='Helvetica-Bold'
        ))

    def create_architecture_diagram(self):
        """Создание архитектурной диаграммы"""
        d = Drawing(450, 350)

        # Цвета брендбука
        red = colors.HexColor('#E11D2B')
        silver = colors.HexColor('#C0C5CC')
        black = colors.HexColor('#1A1A1A')
        light_gray = colors.HexColor('#F1F5F9')

        # Фон
        d.add(Rect(0, 0, 450, 350, fillColor=light_gray, strokeColor=None))

        # Frontend слой (сверху)
        d.add(Rect(50, 280, 100, 50, fillColor=red, strokeColor=black, strokeWidth=1))
        d.add(String(100, 305, 'Web (Next.js)', fontSize=10, textAnchor='middle', fillColor=colors.white))

        d.add(Rect(170, 280, 100, 50, fillColor=red, strokeColor=black, strokeWidth=1))
        d.add(String(220, 305, 'Admin (Next.js)', fontSize=10, textAnchor='middle', fillColor=colors.white))

        d.add(Rect(290, 280, 100, 50, fillColor=red, strokeColor=black, strokeWidth=1))
        d.add(String(340, 305, 'Mobile (RN)', fontSize=10, textAnchor='middle', fillColor=colors.white))

        # API Gateway
        d.add(Rect(150, 200, 150, 40, fillColor=silver, strokeColor=black, strokeWidth=2))
        d.add(String(225, 220, 'API Gateway', fontSize=11, textAnchor='middle', fontName='Helvetica-Bold'))
        d.add(String(225, 208, '(Nginx + Rate Limit)', fontSize=8, textAnchor='middle'))

        # Backend сервисы
        d.add(Rect(50, 120, 120, 50, fillColor=colors.HexColor('#3B82F6'), strokeColor=black, strokeWidth=1))
        d.add(String(110, 145, 'API (NestJS)', fontSize=10, textAnchor='middle', fillColor=colors.white))
        d.add(String(110, 133, 'REST + WebSocket', fontSize=8, textAnchor='middle', fillColor=colors.white))

        d.add(Rect(190, 120, 100, 50, fillColor=colors.HexColor('#3B82F6'), strokeColor=black, strokeWidth=1))
        d.add(String(240, 145, 'Worker', fontSize=10, textAnchor='middle', fillColor=colors.white))
        d.add(String(240, 133, '(BullMQ)', fontSize=8, textAnchor='middle', fillColor=colors.white))

        d.add(Rect(310, 120, 90, 50, fillColor=colors.HexColor('#3B82F6'), strokeColor=black, strokeWidth=1))
        d.add(String(355, 145, 'TG Bot', fontSize=10, textAnchor='middle', fillColor=colors.white))
        d.add(String(355, 133, '(grammy.js)', fontSize=8, textAnchor='middle', fillColor=colors.white))

        # Database слой
        d.add(Rect(30, 30, 80, 50, fillColor=colors.HexColor('#10B981'), strokeColor=black, strokeWidth=1))
        d.add(String(70, 55, 'PostgreSQL', fontSize=9, textAnchor='middle', fillColor=colors.white))
        d.add(String(70, 43, '+ Prisma', fontSize=8, textAnchor='middle', fillColor=colors.white))

        d.add(Rect(130, 30, 70, 50, fillColor=colors.HexColor('#DC2626'), strokeColor=black, strokeWidth=1))
        d.add(String(165, 55, 'Redis', fontSize=9, textAnchor='middle', fillColor=colors.white))
        d.add(String(165, 43, 'Cache+Queue', fontSize=7, textAnchor='middle', fillColor=colors.white))

        d.add(Rect(220, 30, 80, 50, fillColor=colors.HexColor('#F59E0B'), strokeColor=black, strokeWidth=1))
        d.add(String(260, 55, 'Meilisearch', fontSize=9, textAnchor='middle', fillColor=colors.white))
        d.add(String(260, 43, 'Full-text', fontSize=7, textAnchor='middle', fillColor=colors.white))

        d.add(Rect(320, 30, 90, 50, fillColor=colors.HexColor('#8B5CF6'), strokeColor=black, strokeWidth=1))
        d.add(String(365, 55, 'MinIO/S3', fontSize=9, textAnchor='middle', fillColor=colors.white))
        d.add(String(365, 43, 'Media Storage', fontSize=7, textAnchor='middle', fillColor=colors.white))

        # Стрелки связей
        # Frontend -> Gateway
        d.add(Line(100, 280, 225, 240, strokeColor=black, strokeWidth=1))
        d.add(Line(220, 280, 225, 240, strokeColor=black, strokeWidth=1))
        d.add(Line(340, 280, 225, 240, strokeColor=black, strokeWidth=1))

        # Gateway -> Backend
        d.add(Line(225, 200, 110, 170, strokeColor=black, strokeWidth=1))
        d.add(Line(225, 200, 240, 170, strokeColor=black, strokeWidth=1))
        d.add(Line(225, 200, 355, 170, strokeColor=black, strokeWidth=1))

        # Backend -> DB
        d.add(Line(110, 120, 70, 80, strokeColor=black, strokeWidth=1))
        d.add(Line(110, 120, 165, 80, strokeColor=black, strokeWidth=1))
        d.add(Line(240, 120, 165, 80, strokeColor=black, strokeWidth=1))
        d.add(Line(240, 120, 260, 80, strokeColor=black, strokeWidth=1))
        d.add(Line(110, 120, 365, 80, strokeColor=black, strokeWidth=1))

        return d

    def create_flow_diagram(self):
        """Диаграмма потока размещения объявления"""
        d = Drawing(450, 400)

        red = colors.HexColor('#E11D2B')
        green = colors.HexColor('#10B981')
        orange = colors.HexColor('#F59E0B')
        gray = colors.HexColor('#94A3B8')

        y_start = 360
        step_h = 50

        steps = [
            ("1. Пользователь создает черновик", gray),
            ("2. Заполняет характеристики авто", gray),
            ("3. Загружает фото (pre-signed URL)", orange),
            ("4. Worker обрабатывает фото", orange),
            ("5. Отправка на модерацию", red),
            ("6. Автомодерация (AI + правила)", orange),
            ("7. Ручная модерация (если нужно)", orange),
            ("8. Публикация объявления", green)
        ]

        for i, (text, color) in enumerate(steps):
            y = y_start - i * step_h
            d.add(Rect(50, y, 350, 40, fillColor=color, strokeColor=colors.black, strokeWidth=1))
            d.add(String(225, y + 23, text, fontSize=10, textAnchor='middle',
                        fillColor=colors.white, fontName='Helvetica-Bold'))

            # Стрелка вниз
            if i < len(steps) - 1:
                d.add(Line(225, y, 225, y - 10, strokeColor=colors.black, strokeWidth=2))
                # Наконечник стрелки
                d.add(Line(220, y - 5, 225, y - 10, strokeColor=colors.black, strokeWidth=2))
                d.add(Line(230, y - 5, 225, y - 10, strokeColor=colors.black, strokeWidth=2))

        return d

    def create_database_schema_table(self):
        """Таблица основных сущностей БД"""
        data = [
            ['Таблица', 'Описание', 'Ключевые поля'],
            ['User', 'Пользователи системы', 'email, role, status, isDealer'],
            ['Listing', 'Объявления (авто/запчасти)', 'kind, status, brandId, price, VIN'],
            ['ListingPhoto', 'Фотографии объявлений', 'url, pHash, sortOrder'],
            ['Brand / Model', 'Справочники авто', 'slug, name, популярность'],
            ['Category', 'Категории объявлений', 'slug, attributesSchema, isActive'],
            ['Conversation', 'Чаты между покупателем/продавцом', 'listingId, buyerId, sellerId'],
            ['Message', 'Сообщения в чатах', 'body, attachments, readAt'],
            ['Review', 'Отзывы о продавцах', 'rating, text, status'],
            ['Order', 'Платежи (продвижение)', 'tariffId, amountRub, status'],
            ['VerifiedPhone', 'Верифицированные телефоны', 'phone, verifiedVia (WhatsApp)'],
            ['DealerProfile', 'Профили дилеров/разборок', 'type, companyName, status'],
            ['ListingPartCompat', 'Совместимость запчастей', 'listingId, brandId, modelId'],
        ]

        table = Table(data, colWidths=[4*cm, 6*cm, 7*cm])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E11D2B')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 11),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#F8FAFC')),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#CBD5E1')),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING', (0, 0), (-1, -1), 8),
            ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ]))

        return table

    def create_tech_stack_table(self):
        """Таблица технологического стека"""
        data = [
            ['Слой', 'Технология', 'Версия/Детали'],
            ['Frontend', 'Next.js (App Router)', '15.5+ с React 19'],
            ['', 'TypeScript', 'Strict mode'],
            ['', 'Tailwind CSS + shadcn/ui', 'Кастомная тема'],
            ['', 'TanStack Query', 'Клиентский state'],
            ['Backend', 'NestJS', '11+ на Fastify'],
            ['', 'Prisma ORM', '6.6+'],
            ['', 'PostgreSQL', '16'],
            ['', 'Redis', '7 (cache, queue, pub/sub)'],
            ['', 'BullMQ', 'Фоновые задачи'],
            ['Поиск', 'Meilisearch', 'Full-text + фильтры'],
            ['Хранилище', 'MinIO (S3-compatible)', 'Медиа файлы'],
            ['Аутентификация', 'JWT + Argon2id', 'Access 15м, Refresh 30д'],
            ['Верификация', 'Green API (WhatsApp)', 'OTP через WhatsApp'],
            ['Платежи', 'ЮKassa + Tinkoff', 'Webhook интеграция'],
            ['Аналитика', 'Plausible + PostHog', 'Self-hosted'],
            ['Мониторинг', 'Sentry + Grafana', 'Ошибки + метрики'],
            ['Mobile', 'React Native (Expo)', 'Фаза 3'],
            ['Монорепа', 'pnpm + Turborepo', 'Workspaces'],
        ]

        table = Table(data, colWidths=[3.5*cm, 6*cm, 7.5*cm])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1A1A1A')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 11),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#E2E8F0')),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ]))

        return table

    def add_title_page(self):
        """Титульная страница"""
        self.story.append(Spacer(1, 3*cm))

        title = Paragraph("Avto05.ru", self.styles['CustomTitle'])
        self.story.append(title)

        subtitle = Paragraph(
            "Техническая презентация проекта<br/>Региональная доска объявлений",
            self.styles['CustomBody']
        )
        subtitle.style.alignment = TA_CENTER
        subtitle.style.fontSize = 14
        subtitle.style.leading = 20
        self.story.append(subtitle)

        self.story.append(Spacer(1, 2*cm))

        # Ключевая информация
        info_text = f"""
        <b>Дата создания:</b> {datetime.now().strftime('%d.%m.%Y')}<br/>
        <b>Статус:</b> Фаза 3 - Расширение функционала<br/>
        <b>Архитектура:</b> Монорепозиторий (pnpm + Turborepo)<br/>
        <b>Целевой регион:</b> Дагестан + СКФО<br/>
        <b>Технологии:</b> Next.js 15, NestJS 11, PostgreSQL 16, React Native
        """

        info = Paragraph(info_text, self.styles['CustomBody'])
        info.style.alignment = TA_CENTER
        info.style.fontSize = 11
        info.style.leading = 16
        self.story.append(info)

        self.story.append(PageBreak())

    def add_overview(self):
        """Обзор проекта"""
        self.story.append(Paragraph("1. Обзор проекта", self.styles['SectionHeader']))

        text = """
        <b>Avto05.ru</b> — это региональная доска объявлений для продажи автомобилей,
        автозапчастей и сопутствующих товаров. Проект ориентирован на рынок Республики
        Дагестан с планами расширения на весь Северо-Кавказский федеральный округ.
        """
        self.story.append(Paragraph(text, self.styles['CustomBody']))
        self.story.append(Spacer(1, 0.5*cm))

        # Ключевые особенности
        self.story.append(Paragraph("Ключевые отличия от конкурентов:", self.styles['SubHeader']))

        features = [
            "<b>Локальный фокус:</b> таргетинг на региональный рынок, а не федеральный",
            "<b>Низкий порог входа:</b> регистрация только по email, бесплатные базовые объявления",
            "<b>Верификация через WhatsApp:</b> подтверждение телефона при размещении объявления",
            "<b>Поддержка запчастей:</b> отдельная категория с совместимостью по маркам/моделям",
            "<b>Разборки (Dismantlers):</b> отдельный тип дилерского профиля",
            "<b>Telegram-интеграция:</b> уведомления и быстрый постинг через бота",
            "<b>VIN-декодирование:</b> автоматическое определение характеристик авто",
            "<b>Антифрод:</b> perceptual hash фото, дедупликация текста, автомодерация"
        ]

        for feature in features:
            self.story.append(Paragraph(f"• {feature}", self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        # Целевая аудитория
        self.story.append(Paragraph("Целевая аудитория:", self.styles['SubHeader']))

        audience_text = """
        <b>Частные продавцы:</b> физические лица, продающие свой автомобиль (возраст 22-55,
        преимущественно мужчины)<br/>
        <b>Покупатели:</b> ищут авто в своем регионе, чувствительны к цене<br/>
        <b>Автосалоны и перекупы:</b> дилерские аккаунты с массовой загрузкой<br/>
        <b>Разборки:</b> продажа б/у запчастей с указанием совместимости<br/>
        <b>Магазины запчастей:</b> новые запчасти, шины, аксессуары
        """
        self.story.append(Paragraph(audience_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

    def add_architecture(self):
        """Архитектура системы"""
        self.story.append(Paragraph("2. Архитектура системы", self.styles['SectionHeader']))

        # Архитектурная диаграмма
        self.story.append(Paragraph("2.1. Высокоуровневая архитектура", self.styles['SubHeader']))
        arch_diagram = self.create_architecture_diagram()
        self.story.append(arch_diagram)
        self.story.append(Spacer(1, 0.5*cm))

        arch_text = """
        Проект построен по микросервисной архитектуре с четким разделением ответственности:
        """
        self.story.append(Paragraph(arch_text, self.styles['CustomBody']))
        self.story.append(Spacer(1, 0.3*cm))

        components = [
            ("<b>Frontend слой:</b>", "Web (Next.js 15), Admin панель (Next.js), Mobile приложение (React Native)"),
            ("<b>API Gateway:</b>", "Nginx с rate limiting и базовым WAF"),
            ("<b>Backend сервисы:</b>", "API (NestJS + Fastify), Worker (BullMQ), Telegram Bot (grammy.js)"),
            ("<b>Data слой:</b>", "PostgreSQL 16, Redis 7, Meilisearch, MinIO/S3")
        ]

        for title, desc in components:
            self.story.append(Paragraph(f"{title} {desc}", self.styles['CustomBody']))

        self.story.append(PageBreak())

        # Структура монорепозитория
        self.story.append(Paragraph("2.2. Структура монорепозитория", self.styles['SubHeader']))

        structure_text = """
        Проект организован как монорепозиторий на <b>pnpm workspaces + Turborepo</b>:
        """
        self.story.append(Paragraph(structure_text, self.styles['CustomBody']))
        self.story.append(Spacer(1, 0.3*cm))

        structure = """
        <font name="Courier" size="8">
        avto05.ru/<br/>
        ├── apps/<br/>
        │   ├── web/              # Next.js 15 - публичный сайт<br/>
        │   ├── admin/            # Next.js - админ панель<br/>
        │   ├── api/              # NestJS - REST API + WebSocket<br/>
        │   ├── worker/           # NestJS - фоновые задачи (BullMQ)<br/>
        │   ├── bot-telegram/     # grammy.js - Telegram бот<br/>
        │   ├── mobile/           # React Native / Expo<br/>
        │   └── mock-api/         # Мок API для разработки<br/>
        ├── packages/<br/>
        │   ├── ui/               # shadcn/ui + кастомные компоненты<br/>
        │   ├── db/               # Prisma schema + миграции<br/>
        │   ├── types/            # Общие TypeScript типы<br/>
        │   ├── validators/       # Zod схемы (API контракты)<br/>
        │   └── config/           # Общие конфиги (ESLint, TS, Tailwind)<br/>
        ├── docs/                 # Архитектурная документация<br/>
        └── infra/<br/>
            ├── docker/           # Dockerfiles<br/>
            ├── compose/          # docker-compose конфиги<br/>
            └── nginx/            # Nginx конфигурация
        </font>
        """
        self.story.append(Paragraph(structure, self.styles['CodeBlock']))

        self.story.append(PageBreak())

    def add_tech_stack(self):
        """Технологический стек"""
        self.story.append(Paragraph("3. Технологический стек", self.styles['SectionHeader']))

        self.story.append(Paragraph("3.1. Полный стек технологий", self.styles['SubHeader']))
        self.story.append(Spacer(1, 0.3*cm))

        self.story.append(self.create_tech_stack_table())
        self.story.append(Spacer(1, 0.5*cm))

        # Особенности имплементации
        self.story.append(Paragraph("3.2. Ключевые технические решения", self.styles['SubHeader']))

        decisions = [
            ("<b>Аутентификация:</b>", "Только email + пароль (требование законодательства РФ). OAuth не используется. JWT access token (15 мин) + refresh token (30 дней с ротацией)."),
            ("<b>Верификация телефона:</b>", "Через WhatsApp (Green API) при первом размещении объявления. Fallback на email при недоступности WhatsApp."),
            ("<b>Загрузка фото:</b>", "Pre-signed URL → прямая загрузка в S3/MinIO → worker обработка (resize, AVIF/WebP, EXIF strip, perceptual hash, blur госномеров)."),
            ("<b>Поиск:</b>", "Meilisearch для быстрого full-text поиска с фильтрами. Fallback на Prisma для сложных запросов."),
            ("<b>Модерация:</b>", "Включаемая/выключаемая система с автомодерацией (стоп-слова, blacklist, perceptual hash дубликаты) и ручной проверкой."),
            ("<b>Real-time:</b>", "Socket.IO для чата и уведомлений. Redis Pub/Sub для масштабирования WebSocket."),
            ("<b>Кеширование:</b>", "ISR в Next.js для страниц, Redis для API responses, ETag для статических справочников."),
        ]

        for title, desc in decisions:
            p = Paragraph(f"{title} {desc}", self.styles['CustomBody'])
            self.story.append(KeepTogether([p, Spacer(1, 0.2*cm)]))

        self.story.append(PageBreak())

    def add_database(self):
        """База данных"""
        self.story.append(Paragraph("4. База данных", self.styles['SectionHeader']))

        self.story.append(Paragraph("4.1. Схема PostgreSQL + Prisma", self.styles['SubHeader']))

        db_text = """
        База данных спроектирована с учетом расширения на универсальную доску объявлений.
        Использует PostgreSQL 16 с Prisma ORM для типобезопасных запросов.
        """
        self.story.append(Paragraph(db_text, self.styles['CustomBody']))
        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("Основные таблицы:", self.styles['SubHeader']))
        self.story.append(Spacer(1, 0.3*cm))

        self.story.append(self.create_database_schema_table())
        self.story.append(Spacer(1, 0.5*cm))

        # Ключевые особенности схемы
        self.story.append(Paragraph("4.2. Особенности схемы данных", self.styles['SubHeader']))

        schema_features = [
            ("<b>ID генерация:</b>", "CUID2 вместо автоинкремента (защита от enumeration атак, URL-friendly)"),
            ("<b>Soft delete:</b>", "Поля deletedAt для User, Listing, Message. Хард-удаление через 30 дней."),
            ("<b>Денормализация:</b>", "Listing хранит brandName, modelName, regionName для быстрых списков без JOIN."),
            ("<b>JSONB атрибуты:</b>", "Listing.attributes — расширяемые поля по категории с валидацией через Zod."),
            ("<b>Audit trail:</b>", "ListingHistory для отслеживания всех изменений объявлений."),
            ("<b>Perceptual hash:</b>", "ListingPhoto.pHash для поиска визуальных дубликатов (64-bit hash)."),
            ("<b>Полиморфизм:</b>", "Listing.kind (VEHICLE/PART/WHEEL) с разными наборами полей и валидацией."),
            ("<b>Индексы:</b>", "Составные индексы на (status, publishedAt), (brandId, modelId, year) для быстрых фильтров."),
        ]

        for title, desc in schema_features:
            self.story.append(Paragraph(f"{title} {desc}", self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        # Миграции
        self.story.append(Paragraph("4.3. Миграции", self.styles['SubHeader']))

        migrations_text = """
        Всего выполнено <b>13 миграций</b> (от 0001_init до 20260511101033_w11_parts_foundation).
        Последняя миграция добавила поддержку запчастей: новые enums (ListingKind, PartCondition,
        PartOriginality, DealerType), поля на Listing, таблицу ListingPartCompat для совместимости.
        """
        self.story.append(Paragraph(migrations_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

    def add_api_overview(self):
        """API обзор"""
        self.story.append(Paragraph("5. API и интеграции", self.styles['SectionHeader']))

        self.story.append(Paragraph("5.1. REST API эндпоинты", self.styles['SubHeader']))

        api_text = """
        API построен на NestJS + Fastify, следует REST принципам и версионируется (/v1).
        Все эндпоинты задокументированы в OpenAPI (Swagger UI на /docs).
        """
        self.story.append(Paragraph(api_text, self.styles['CustomBody']))
        self.story.append(Spacer(1, 0.3*cm))

        # Группы эндпоинтов
        endpoints = [
            ("Аутентификация", "/auth/*", "register, login, logout, refresh, password reset, email verify"),
            ("Верификация", "/verification/*", "phone/start, phone/confirm, phone/resend (WhatsApp OTP)"),
            ("Каталог", "/catalog/*", "brands, models, generations, regions, cities (с кешированием)"),
            ("Категории", "/categories/*", "дерево категорий, JSON-схемы атрибутов"),
            ("Объявления", "/listings/*", "CRUD, search, фильтры, фото, продвижение, похожие"),
            ("Поиск", "/search/*", "suggest (автокомплит), saved (сохраненные поиски)"),
            ("Избранное", "/me/favorites/*", "добавление/удаление избранного"),
            ("Чат", "/conversations/*", "список диалогов, сообщения, WebSocket для real-time"),
            ("Профиль", "/me/*", "текущий пользователь, настройки, уведомления, устройства"),
            ("Пользователи", "/users/:id", "публичный профиль, объявления продавца, отзывы"),
            ("Платежи", "/billing/*", "тарифы, создание заказов, webhook от ЮKassa"),
            ("Модерация", "/mod/*", "очередь, approve/reject, репорты, баны (MODERATOR+)"),
            ("Админка", "/admin/*", "управление каталогом, юзерами, конфигом, аналитикой (ADMIN+)"),
            ("VIN", "/vin/*", "decode (WMI+NHTSA), recognize (OCR с фото), vehicle report"),
            ("Запчасти", "/parts/*", "vehicle-by-vin (для формы совместимости)"),
            ("Дилеры", "/dealers", "список дилеров с фильтрацией по типу и региону"),
        ]

        data = [['Группа', 'Base Path', 'Описание']]
        data.extend(endpoints)

        table = Table(data, colWidths=[3.5*cm, 3.5*cm, 10*cm])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E11D2B')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 10),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#E2E8F0')),
            ('FONTSIZE', (0, 1), (-1, -1), 8),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ]))

        self.story.append(table)
        self.story.append(Spacer(1, 0.5*cm))

        # WebSocket
        self.story.append(Paragraph("5.2. WebSocket (Socket.IO)", self.styles['SubHeader']))

        ws_text = """
        Real-time соединение на wss://api.avto05.ru/ws для чата и уведомлений.<br/>
        <b>События server→client:</b> message:new, message:read, conversation:updated,
        notification, listing:status-changed<br/>
        <b>События client→server:</b> conversation:join, conversation:leave, typing<br/>
        <b>Аутентификация:</b> JWT в query.token или auth.token<br/>
        <b>Rooms:</b> user:&lt;id&gt;, conversation:&lt;id&gt; для таргетированной отправки
        """
        self.story.append(Paragraph(ws_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

        # Внешние интеграции
        self.story.append(Paragraph("5.3. Внешние интеграции", self.styles['SubHeader']))

        integrations = [
            ("<b>Green API (WhatsApp):</b>", "Отправка OTP-кодов для верификации телефона. Основной + резервный инстанс. Rate limit 10 сообщений/мин."),
            ("<b>UniSender Go:</b>", "Транзакционная email-рассылка (подтверждение email, сброс пароля, уведомления)."),
            ("<b>Yandex SmartCaptcha:</b>", "Защита форм регистрации/входа от ботов."),
            ("<b>ЮKassa + Tinkoff:</b>", "Прием платежей за продвижение объявлений. Webhook-уведомления о статусе платежа."),
            ("<b>Yandex Maps API:</b>", "Геокодирование, карта объявлений, гео-поиск по радиусу."),
            ("<b>NHTSA (VIN декодер):</b>", "Декодирование VIN для автозаполнения характеристик авто."),
            ("<b>Tesseract.js (OCR):</b>", "Распознавание VIN с фотографии шильдика (/vin/recognize)."),
            ("<b>Firebase Cloud Messaging:</b>", "Push-уведомления для iOS/Android приложений."),
            ("<b>Telegram Bot API:</b>", "Уведомления и быстрый постинг объявлений через бота."),
            ("<b>Plausible / PostHog:</b>", "Аналитика посещений и продуктовые метрики (self-hosted)."),
            ("<b>Sentry:</b>", "Отслеживание ошибок frontend и backend."),
        ]

        for title, desc in integrations:
            p = Paragraph(f"{title} {desc}", self.styles['CustomBody'])
            self.story.append(KeepTogether([p, Spacer(1, 0.2*cm)]))

        self.story.append(PageBreak())

    def add_business_flow(self):
        """Бизнес-процессы"""
        self.story.append(Paragraph("6. Ключевые бизнес-процессы", self.styles['SectionHeader']))

        self.story.append(Paragraph("6.1. Размещение объявления", self.styles['SubHeader']))

        self.story.append(self.create_flow_diagram())
        self.story.append(Spacer(1, 0.5*cm))

        flow_text = """
        <b>Детали процесса:</b><br/>
        1. <b>Черновик (DRAFT):</b> пользователь создает объявление, заполняет характеристики.
        При первом размещении система запрашивает верификацию телефона через WhatsApp.<br/>
        2. <b>Загрузка фото:</b> клиент получает pre-signed URL от API, загружает фото напрямую в S3.<br/>
        3. <b>Worker обработка:</b> resize в 4 варианта (320/640/1280/1920), конвертация в AVIF/WebP,
        удаление EXIF, расчет perceptual hash, ML-определение госномеров и их блюр.<br/>
        4. <b>Отправка (SUBMITTED):</b> объявление попадает в очередь модерации.<br/>
        5. <b>Автомодерация:</b> проверка стоп-слов, blacklist телефонов, поиск дубликатов по pHash и contentHash.<br/>
        6. <b>Ручная модерация:</b> если автомодерация неоднозначна (NEEDS_HUMAN), модератор принимает решение.<br/>
        7. <b>Публикация (PUBLISHED):</b> объявление индексируется в Meilisearch и становится видимым на сайте.<br/>
        8. <b>Автоэкспирация:</b> через 60 дней статус меняется на EXPIRED (worker cron задача).
        """
        self.story.append(Paragraph(flow_text, self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        # Модерация
        self.story.append(Paragraph("6.2. Система модерации", self.styles['SubHeader']))

        moderation_text = """
        Модерация включается/выключается через <b>ModerationConfig</b> (singleton в БД):<br/>
        • <b>premoderationEnabled:</b> глобальный переключатель<br/>
        • <b>perCategory:</b> настройки по категориям<br/>
        • <b>firstNListingsRequireReview:</b> первые N объявлений новых пользователей всегда проверяются вручную<br/>
        • <b>autoModerationRules:</b> стоп-слова, blacklist телефонов/email/IP, pHash-blacklist<br/>
        • <b>fraudScore thresholds:</b> автоматический reject/approve на основе скоринга<br/><br/>

        <b>Fraud detection:</b><br/>
        • Perceptual hash фото — поиск визуальных дубликатов (Hamming distance &lt; 8)<br/>
        • SimHash текста описания — поиск копипасты (Hamming distance &lt; 8)<br/>
        • Device fingerprint — отслеживание подозрительных устройств<br/>
        • Geo-velocity — резкая смена геолокации за короткое время<br/>
        • Rate of listing creation — массовый спам объявлений
        """
        self.story.append(Paragraph(moderation_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

        # Запчасти
        self.story.append(Paragraph("6.3. Работа с запчастями (Track W11-W14)", self.styles['SubHeader']))

        parts_text = """
        Начиная с миграции <b>20260511101033_w11_parts_foundation</b>, система поддерживает
        объявления-запчасти как отдельный тип (Listing.kind = PART | WHEEL):<br/><br/>

        <b>Ключевые поля:</b><br/>
        • <b>partCondition:</b> NEW | USED | REFURBISHED | FOR_REPAIR<br/>
        • <b>partOriginality:</b> OEM | ORIGINAL | AFTERMARKET | UNKNOWN<br/>
        • <b>partNumber:</b> артикул/OEM номер (нормализуется к uppercase без пробелов)<br/>
        • <b>partBrand:</b> бренд запчасти (Bosch, Brembo и т.д.)<br/>
        • <b>partCategorySlug:</b> категория (parts/brakes, parts/engine и т.д.)<br/>
        • <b>compatibleVehicles[]:</b> массив совместимости через таблицу ListingPartCompat<br/><br/>

        <b>Таблица совместимости (ListingPartCompat):</b><br/>
        Связывает объявление-запчасть с марками/моделями/поколениями авто, для которых она подходит.
        Каждая запись содержит brandId (обязательно), опциональные modelId/generationId,
        и диапазон годов (yearFrom/yearTo). При поиске пользователь может фильтровать
        "запчасти для BMW X5 2015-2018" — система найдет все совместимые записи.<br/><br/>

        <b>API расширения:</b><br/>
        • <b>POST /v1/listings</b> — принимает kind=PART с обязательными полями партов<br/>
        • <b>GET /v1/listings</b> — новые фильтры: kind, partCategorySlug, partCondition,
        partOriginality, partNumber, compatibleBrandId, compatibleModelId<br/>
        • <b>GET /v1/parts/vehicle-by-vin/:vin</b> — декодирует VIN и возвращает brandId/modelId/year
        для предзаполнения формы совместимости<br/><br/>

        <b>Типы дилеров (DealerProfile.type):</b><br/>
        • <b>DEALERSHIP</b> — автосалон (новые авто)<br/>
        • <b>DISMANTLING</b> — разборка (б/у запчасти)<br/>
        • <b>PARTS_SHOP</b> — магазин запчастей (новые запчасти, шины)<br/>
        • <b>SERVICE_STATION</b> — СТО (фаза 4, пока недоступен для self-assign)<br/><br/>

        <b>Публичный каталог разборок:</b><br/>
        <b>GET /v1/dealers?type=DISMANTLING</b> — список активных разборок с фильтрацией по региону
        и подсчетом активных объявлений.
        """
        self.story.append(Paragraph(parts_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

    def add_frontend(self):
        """Frontend приложения"""
        self.story.append(Paragraph("7. Frontend приложения", self.styles['SectionHeader']))

        self.story.append(Paragraph("7.1. Web (Next.js 15 App Router)", self.styles['SubHeader']))

        web_text = """
        Публичный сайт построен на <b>Next.js 15</b> с React 19, использует App Router
        для оптимизации загрузки и SEO. Дизайн следует фирменному стилю с цветами логотипа
        (красный #E11D2B, серебро, черный).
        """
        self.story.append(Paragraph(web_text, self.styles['CustomBody']))
        self.story.append(Spacer(1, 0.3*cm))

        # Основные страницы
        pages = [
            ("Главная (/)", "Поиск, категории, топ объявлений, популярные бренды/города, персонализация"),
            ("Поиск (/search)", "Фильтры (марка, модель, год, цена, регион), карта, сортировки, сохраненные поиски"),
            ("Карточка (/listing/[shortId])", "Галерея фото, характеристики, продавец, похожие, кнопки связи"),
            ("Создание (/listing/new)", "Мультишаговый мастер: VIN→характеристики→фото→описание→цена→контакт"),
            ("Запчасти (/parts)", "Каталог категорий запчастей, фильтры по совместимости"),
            ("Разборки (/dismantlers)", "Список разборок по регионам с контактами и количеством объявлений"),
            ("Профиль (/users/:id)", "Публичный профиль продавца, его объявления, отзывы"),
            ("ЛК (/me/*)", "Мои объявления, избранное, чаты, уведомления, настройки"),
            ("Сообщения (/messages)", "Список диалогов, чат с продавцом (WebSocket)"),
            ("Сравнение (/compare)", "До 4 объявлений side-by-side с diff характеристик"),
            ("Аутентификация", "/login, /register, /forgot, /verify-email, /verify-phone"),
            ("Платежи (/billing)", "Тарифы продвижения, история заказов"),
        ]

        data = [['Страница', 'Описание']]
        data.extend(pages)

        table = Table(data, colWidths=[5*cm, 12*cm])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1A1A1A')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 10),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#E2E8F0')),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ]))

        self.story.append(table)
        self.story.append(Spacer(1, 0.5*cm))

        # UI компоненты
        self.story.append(Paragraph("7.2. Компонентная библиотека (packages/ui)", self.styles['SubHeader']))

        ui_text = """
        Базовые компоненты взяты из <b>shadcn/ui</b>, кастомизированы под дизайн-систему проекта.
        Все компоненты задокументированы в Storybook.<br/><br/>

        <b>Ключевые компоненты:</b><br/>
        • <b>Button:</b> варианты primary (красный), secondary, ghost, danger, silver (металлик-градиент)<br/>
        • <b>ListingCard / HomeListingCard:</b> карточка объявления с фото, ценой, бейджами<br/>
        • <b>SearchBar:</b> поиск с автокомплитом марок/моделей<br/>
        • <b>FilterSidebar / FilterBottomSheet:</b> панель фильтров (desktop/mobile)<br/>
        • <b>PhotoGallery:</b> галерея с fullscreen, zoom, свайпами<br/>
        • <b>Badge:</b> TOP (красный), PREMIUM (серебро), VERIFIED (зеленый), NEW, DEALER<br/>
        • <b>PriceTag:</b> цена с табличными цифрами + индикатор "ниже рынка"<br/>
        • <b>Stepper:</b> мультишаговый мастер размещения<br/>
        • <b>DealerTypeBadge:</b> бейджи типов дилеров (разборка, автосалон, магазин)<br/>
        • <b>ChatView:</b> интерфейс чата с WebSocket интеграцией<br/>
        • <b>EmptyState, Skeleton, Toast:</b> вспомогательные компоненты
        """
        self.story.append(Paragraph(ui_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

        # Админка
        self.story.append(Paragraph("7.3. Admin панель (apps/admin)", self.styles['SubHeader']))

        admin_text = """
        Административная панель на <b>отдельном домене</b> (admin.avto05.ru) с ролевым доступом.<br/><br/>

        <b>Модераторская панель (MODERATOR):</b><br/>
        • Очередь объявлений на проверку (фильтры по статусу, категории, fraud score)<br/>
        • Approve/Reject/Request Edit с указанием причины<br/>
        • Просмотр репортов от пользователей<br/>
        • Бан/разбан пользователей с указанием срока<br/>
        • История действий модератора<br/><br/>

        <b>Административная панель (ADMIN):</b><br/>
        • <b>Пользователи:</b> поиск, фильтры, просмотр профиля, изменение статуса/роли, история действий<br/>
        • <b>Каталог:</b> CRUD брендов/моделей/поколений, загрузка логотипов, массовый импорт<br/>
        • <b>Регионы и города:</b> управление справочником геолокаций<br/>
        • <b>Категории:</b> дерево категорий, редактор JSON-схем атрибутов<br/>
        • <b>Конфиг модерации:</b> toggle премодерации, стоп-слова, blacklist, пороги автомодерации<br/>
        • <b>Тарифы:</b> управление тарифными планами продвижения<br/>
        • <b>Баннеры:</b> управление рекламными баннерами на сайте<br/>
        • <b>Аналитика:</b> дашборд с ключевыми метриками (DAU/MAU, конверсии, fraud rate)<br/>
        • <b>Audit log:</b> полная история административных действий с фильтрами<br/><br/>

        <b>Суперадмин (SUPERADMIN):</b><br/>
        • Изменение ролей пользователей (требует MFA)<br/>
        • Критичные операции (массовое удаление, изменение конфигурации платежей)
        """
        self.story.append(Paragraph(admin_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

    def add_deployment(self):
        """Развертывание и инфраструктура"""
        self.story.append(Paragraph("8. Развертывание и инфраструктура", self.styles['SectionHeader']))

        self.story.append(Paragraph("8.1. Development окружение", self.styles['SubHeader']))

        dev_text = """
        Локальное окружение поднимается через <b>docker-compose</b> (infra/compose/dev.yml):<br/>
        • <b>PostgreSQL 16:</b> порт 5432, данные в volume<br/>
        • <b>Redis 7:</b> порт 6379<br/>
        • <b>Meilisearch:</b> порт 7700<br/>
        • <b>MinIO:</b> порт 9000 (API) + 9001 (UI консоль)<br/>
        • <b>MailHog:</b> порт 1025 (SMTP) + 8025 (UI для просмотра писем)<br/>
        • <b>WhatsApp mock:</b> порт 3030 (эмулятор Green API)<br/><br/>

        <b>Запуск:</b><br/>
        <font name="Courier" size="9">
        $ docker-compose -f infra/compose/dev.yml up -d<br/>
        $ pnpm install<br/>
        $ pnpm --filter @avto05/db prisma migrate dev<br/>
        $ pnpm --filter @avto05/db prisma db seed<br/>
        $ pnpm dev  # запускает все приложения через Turborepo
        </font><br/>

        Приложения доступны на:<br/>
        • Web: http://localhost:3000<br/>
        • Admin: http://localhost:3001<br/>
        • API: http://localhost:4000 (Swagger: /docs)<br/>
        • Worker: http://localhost:4100
        """
        self.story.append(Paragraph(dev_text, self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        # Production
        self.story.append(Paragraph("8.2. Production окружение (планируемое)", self.styles['SubHeader']))

        prod_text = """
        <b>Инфраструктура:</b><br/>
        • <b>Хостинг:</b> VDS/VPS или managed Kubernetes (при масштабировании)<br/>
        • <b>База данных:</b> managed PostgreSQL с репликацией + автобэкапы<br/>
        • <b>Redis:</b> managed Redis cluster для высокой доступности<br/>
        • <b>S3:</b> Yandex Object Storage или AWS S3<br/>
        • <b>CDN:</b> Cloudflare для статики и медиа<br/>
        • <b>SSL:</b> Let's Encrypt через certbot<br/>
        • <b>Мониторинг:</b> Prometheus + Grafana + Loki<br/>
        • <b>CI/CD:</b> GitHub Actions → Docker build → deploy на VPS<br/><br/>

        <b>Безопасность:</b><br/>
        • HTTPS везде, HSTS, CSP headers<br/>
        • Rate limiting через Nginx (requests per IP/user)<br/>
        • WAF (ModSecurity) для базовой защиты от атак<br/>
        • Секреты в переменных окружения (не в коде/git)<br/>
        • Автоматические бэкапы PostgreSQL (ежедневно, retention 30 дней)<br/>
        • 152-ФЗ compliance: согласие на обработку ПДн, политика конфиденциальности<br/><br/>

        <b>Масштабирование:</b><br/>
        • Horizontal scaling API через Nginx upstream<br/>
        • Worker pool для фоновых задач (BullMQ concurrency)<br/>
        • Redis Pub/Sub для синхронизации WebSocket между инстансами<br/>
        • Партиционирование БД по статусу объявлений при росте > 5M записей
        """
        self.story.append(Paragraph(prod_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

    def add_roadmap(self):
        """Дорожная карта"""
        self.story.append(Paragraph("9. Дорожная карта и статус", self.styles['SectionHeader']))

        self.story.append(Paragraph("9.1. Завершенные фазы", self.styles['SubHeader']))

        completed_text = """
        <b>✅ Фаза 0 — Foundation:</b> репозиторий, tooling, дизайн-система, схема БД, контракты API<br/>
        <b>✅ Фаза 1 — MVP:</b> параллельные треки A-F (Auth, Catalog, Listings, Search, Admin, Web UI)<br/>
        <b>✅ Фаза 2 — Расширение:</b> отзывы, сравнение, история просмотров, Telegram-бот<br/>
        <b>🔄 Фаза 3 — Запчасти и мобильные приложения:</b> в процессе
        """
        self.story.append(Paragraph(completed_text, self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("9.2. Текущий статус (Фаза 3)", self.styles['SubHeader']))

        phase3_text = """
        <b>Track W — Parts (запчасти и разборки):</b><br/>
        ✅ W11 — Parts foundation: схема БД, enums, ListingPartCompat<br/>
        ✅ W12 — Parts API: контракты, CRUD, фильтры, Meilisearch интеграция<br/>
        ✅ W14 — Dealer types: DealerProfile.type, публичный листинг разборок<br/>
        🔄 W15 — Parts UI: веб-интерфейс создания объявления-запчасти<br/>
        📋 W16 — Part requests: заявки на покупку запчастей (V2)<br/><br/>

        <b>Track P — Categories:</b><br/>
        ✅ Foundation: модель Category в 0001_init<br/>
        ✅ Endpoints: /categories, /categories/:slug, /categories/:slug/schema<br/>
        🔄 Admin UI: редактор категорий и JSON-схем атрибутов<br/><br/>

        <b>Track O — VIN и проверки:</b><br/>
        ✅ O1 — VIN decode: WMI + NHTSA enrichment<br/>
        ✅ O5 — VIN OCR: распознавание VIN с фото (Tesseract.js)<br/>
        📋 O6 — Vehicle reports: платная интеграция с Автокод/НБКИ<br/><br/>

        <b>Mobile приложения (React Native):</b><br/>
        📋 Структура Expo проекта (apps/mobile/)<br/>
        📋 Auth flow (OAuth не используется, только email+пароль)<br/>
        📋 Основные экраны: Feed, Search, Listing, Profile, Chat<br/>
        📋 Push-уведомления (FCM)<br/>
        📋 Deep links для Telegram-бота
        """
        self.story.append(Paragraph(phase3_text, self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("9.3. Планируемые фазы", self.styles['SubHeader']))

        future_text = """
        <b>Фаза 4 — Монетизация и расширенные функции:</b><br/>
        • Платные тарифы для физлиц (лимит объявлений)<br/>
        • Дилерские пакеты (массовая загрузка, статистика, CRM интеграция)<br/>
        • Продвижение объявлений: TOP (в топе списка), HIGHLIGHT (выделение), PREMIUM (премиум карточка)<br/>
        • Безопасная сделка: эскроу холдирование суммы до передачи авто<br/>
        • Trade-in коннект с салонами<br/>
        • Баннерная реклама<br/><br/>

        <b>Фаза 5 — Расширение категорий:</b><br/>
        • Мотоциклы, коммерческий транспорт, спецтехника<br/>
        • Недвижимость (квартиры, дома, коммерческая)<br/>
        • Работа и услуги<br/>
        • Личные вещи<br/>
        → Становление универсальной доской объявлений по модели Avito<br/><br/>

        <b>Фаза 6 — Региональное расширение:</b><br/>
        • Полное покрытие СКФО (Чечня, Ингушетия, КБР, КЧР, Северная Осетия, Ставропольский край)<br/>
        • Экспансия в другие регионы РФ<br/>
        • Мультиязычность (чеченский, аварский, даргинский для локального SEO)
        """
        self.story.append(Paragraph(future_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

    def add_summary(self):
        """Итоги и рекомендации"""
        self.story.append(Paragraph("10. Итоги и рекомендации", self.styles['SectionHeader']))

        self.story.append(Paragraph("10.1. Сильные стороны проекта", self.styles['SubHeader']))

        strengths = [
            "<b>Продуманная архитектура:</b> монорепозиторий с четким разделением ответственности, расширяемая схема БД",
            "<b>Современный стек:</b> Next.js 15, NestJS 11, PostgreSQL 16, TypeScript strict mode",
            "<b>Готовность к масштабированию:</b> Redis кеширование, Meilisearch поиск, BullMQ для фоновых задач",
            "<b>Безопасность:</b> JWT + refresh rotation, Argon2id, rate limiting, fraud detection",
            "<b>Уникальные фичи:</b> WhatsApp-верификация, VIN OCR, perceptual hash дубликатов, система запчастей",
            "<b>Качество кода:</b> ESLint strict, Prettier, типобезопасность через Zod, тесты",
            "<b>Документация:</b> подробная архитектурная документация, API контракты, OpenAPI",
            "<b>Модульность:</b> packages/* для переиспользования кода между приложениями"
        ]

        for strength in strengths:
            self.story.append(Paragraph(f"✓ {strength}", self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("10.2. Области для улучшения", self.styles['SubHeader']))

        improvements = [
            "<b>Покрытие тестами:</b> увеличить % покрытия unit и e2e тестов (особенно критичных флоу)",
            "<b>Production deployment:</b> докерфайлы готовы, но нет финального CI/CD пайплайна",
            "<b>Мониторинг:</b> настроить Prometheus метрики и алерты в Grafana",
            "<b>Производительность:</b> профилирование медленных запросов, оптимизация N+1",
            "<b>SEO:</b> улучшить schema.org разметку, добавить FAQ/статьи для органического трафика",
            "<b>Мобильные приложения:</b> завершить React Native приложения (apps/mobile в процессе)",
            "<b>A/B тестирование:</b> интеграция с PostHog для экспериментов",
            "<b>Локализация:</b> подготовка к мультиязычности (i18n инфраструктура есть, контент на RU)"
        ]

        for improvement in improvements:
            self.story.append(Paragraph(f"→ {improvement}", self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("10.3. Ключевые рекомендации", self.styles['SubHeader']))

        recommendations_text = """
        <b>1. Приоритизация завершения Фазы 3:</b><br/>
        Сфокусироваться на доработке UI для запчастей (Track W15) и запуске мобильных приложений.
        Это критично для конкурентоспособности — мобильный трафик в регионе высокий.<br/><br/>

        <b>2. Soft launch в Дагестане:</b><br/>
        Провести закрытое бета-тестирование в Махачкале с 50-100 реальными пользователями.
        Собрать обратную связь по UX, выявить баги, откалибровать автомодерацию.<br/><br/>

        <b>3. Маркетинговая стратегия:</b><br/>
        • Партнерство с местными автосалонами и разборками (первые 50 дилеров бесплатно)<br/>
        • Telegram-реклама в региональных авто-чатах<br/>
        • Таргетированная реклама ВКонтакте на аудиторию Дагестана 22-55 лет<br/>
        • SEO-оптимизация под запросы "купить авто махачкала", "автозапчасти дагестан"<br/><br/>

        <b>4. Мониторинг ключевых метрик:</b><br/>
        • Конверсия регистрация → первое объявление (целевой KPI: > 60%)<br/>
        • Среднее время от объявления до первого контакта (цель: < 24 часа)<br/>
        • Доля модерируемых объявлений (цель: автомодерация справляется с 80%+)<br/>
        • Fraud rate (цель: < 5%)<br/><br/>

        <b>5. Техническая стабильность перед запуском:</b><br/>
        • Load testing API (целевая нагрузка: 1000 RPS на листинг)<br/>
        • Настройка автоматических бэкапов PostgreSQL<br/>
        • Uptime мониторинг и алерты в Telegram<br/>
        • Документация для поддержки (runbooks для типичных инцидентов)
        """
        self.story.append(Paragraph(recommendations_text, self.styles['CustomBody']))

        self.story.append(Spacer(1, 0.5*cm))

        # Заключение
        self.story.append(Paragraph("10.4. Заключение", self.styles['SubHeader']))

        conclusion_text = """
        Проект <b>Avto05.ru</b> представляет собой технически зрелую платформу с продуманной
        архитектурой, современным стеком и уникальными для региона функциями. Основной код
        написан качественно, документация подробная, заложен фундамент для масштабирования.<br/><br/>

        Текущее состояние — <b>Фаза 3 (80% готовности)</b>. До полноценного запуска остается:
        • Завершить UI запчастей
        • Выпустить мобильные приложения
        • Провести нагрузочное тестирование
        • Настроить production инфраструктуру<br/><br/>

        <b>Оценка времени до запуска:</b> 4-6 недель интенсивной разработки + 2 недели
        закрытого бета-тестирования.<br/><br/>

        <b>Потенциал проекта:</b> при правильной маркетинговой стратегии и фокусе на
        региональный рынок, платформа может занять лидирующую позицию в Дагестане и СКФО,
        где федеральные игроки (Auto.ru, Avito) не адаптированы под местную специфику.
        """
        self.story.append(Paragraph(conclusion_text, self.styles['CustomBody']))

        self.story.append(PageBreak())

    def generate(self):
        """Генерация PDF документа"""
        print("Создание презентации Avto05.ru...")

        # Добавляем все секции
        self.add_title_page()
        self.add_overview()
        self.add_architecture()
        self.add_tech_stack()
        self.add_database()
        self.add_api_overview()
        self.add_business_flow()
        self.add_frontend()
        self.add_deployment()
        self.add_roadmap()
        self.add_summary()

        # Сохраняем PDF
        self.doc.build(self.story)

        print(f"Презентация успешно создана: {self.filename}")
        print(f"Размер файла: {os.path.getsize(self.filename) / 1024:.1f} KB")
        return self.filename

if __name__ == "__main__":
    presentation = Avto05Presentation()
    presentation.generate()
