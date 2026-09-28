#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Генератор PDF-презентации для проекта Avto05.ru с поддержкой кириллицы
"""

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle,
    KeepTogether
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.shapes import Drawing, Rect, String, Line
from datetime import datetime
import os

# Регистрация шрифтов с поддержкой кириллицы
def register_fonts():
    """Регистрируем DejaVu шрифты для поддержки кириллицы"""
    try:
        # Пытаемся найти системные шрифты
        font_paths = [
            'C:/Windows/Fonts/arial.ttf',
            'C:/Windows/Fonts/arialbd.ttf',
            '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
            '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        ]

        # Проверяем наличие Arial
        if os.path.exists('C:/Windows/Fonts/arial.ttf'):
            pdfmetrics.registerFont(TTFont('ArialUnicode', 'C:/Windows/Fonts/arial.ttf'))
            pdfmetrics.registerFont(TTFont('ArialUnicode-Bold', 'C:/Windows/Fonts/arialbd.ttf'))
            return 'ArialUnicode', 'ArialUnicode-Bold'
        else:
            # Fallback на Helvetica
            return 'Helvetica', 'Helvetica-Bold'
    except Exception as e:
        print(f"Warning: Could not register custom fonts: {e}")
        return 'Helvetica', 'Helvetica-Bold'

class Avto05Presentation:
    def __init__(self):
        self.filename = f"Avto05_Presentation_{datetime.now().strftime('%Y%m%d_%H%M')}.pdf"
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

        # Регистрируем шрифты
        self.font_normal, self.font_bold = register_fonts()

        self._setup_styles()

    def _setup_styles(self):
        """Настройка стилей"""

        # Заголовок
        self.styles.add(ParagraphStyle(
            name='MainTitle',
            parent=self.styles['Title'],
            fontSize=28,
            textColor=colors.HexColor('#E11D2B'),
            spaceAfter=30,
            alignment=TA_CENTER,
            fontName=self.font_bold
        ))

        # Секция
        self.styles.add(ParagraphStyle(
            name='SectionHead',
            parent=self.styles['Heading1'],
            fontSize=16,
            textColor=colors.HexColor('#E11D2B'),
            spaceBefore=20,
            spaceAfter=12,
            fontName=self.font_bold
        ))

        # Подзаголовок
        self.styles.add(ParagraphStyle(
            name='SubHead',
            parent=self.styles['Heading2'],
            fontSize=13,
            textColor=colors.HexColor('#1A1A1A'),
            spaceBefore=10,
            spaceAfter=8,
            fontName=self.font_bold
        ))

        # Текст
        self.styles.add(ParagraphStyle(
            name='CustomBodyText',
            parent=self.styles['Normal'],
            fontSize=10,
            leading=14,
            alignment=TA_JUSTIFY,
            fontName=self.font_normal
        ))

    def create_title_page(self):
        """Титульная страница"""
        self.story.append(Spacer(1, 3*cm))

        title = Paragraph("Avto05.ru", self.styles['MainTitle'])
        self.story.append(title)

        subtitle = Paragraph(
            "Tekhnicheskaya prezentatsiya proekta<br/>Regional'naya doska ob\"yavleniy",
            self.styles['CustomBodyText']
        )
        subtitle.style.alignment = TA_CENTER
        subtitle.style.fontSize = 14
        self.story.append(subtitle)

        self.story.append(Spacer(1, 2*cm))

        info = f"""
        <b>Data sozdaniya:</b> {datetime.now().strftime('%d.%m.%Y')}<br/>
        <b>Status:</b> Faza 3 - Rasshirenie funktsionala<br/>
        <b>Arkhitektura:</b> Monorepozitoriy (pnpm + Turborepo)<br/>
        <b>Tselevoy region:</b> Dagestan + SKFO<br/>
        <b>Tekhnologii:</b> Next.js 15, NestJS 11, PostgreSQL 16, React Native
        """

        info_p = Paragraph(info, self.styles['CustomBodyText'])
        info_p.style.alignment = TA_CENTER
        info_p.style.fontSize = 11
        self.story.append(info_p)

        self.story.append(PageBreak())

    def create_overview(self):
        """Обзор проекта"""
        self.story.append(Paragraph("1. Obzor proekta", self.styles['SectionHead']))

        text = """
        <b>Avto05.ru</b> - eto regional'naya doska ob\"yavleniy dlya prodazhi avtomobiley,
        avtozapchastey i soputstvuyushchikh tovarov. Proekt orientirovan na rynok Respubliki
        Dagestan s planami rasshireniya na ves' Severo-Kavkazskiy federal'nyy okrug.
        """
        self.story.append(Paragraph(text, self.styles['CustomBodyText']))
        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("Klyuchevye otlichiya:", self.styles['SubHead']))

        features = [
            "<b>Lokal'nyy fokus:</b> targeting na regional'nyy rynok",
            "<b>Nizkiy porog vkhoda:</b> registratsiya tol'ko po email",
            "<b>Verifikatsiya cherez WhatsApp:</b> podtverzhdenie telefona pri razmeshchenii",
            "<b>Podderzhka zapchastey:</b> otdel'naya kategoriya s sovmestimostyu",
            "<b>Razborki (Dismantlers):</b> otdel'nyy tip dilerskogo profilya",
            "<b>VIN-dekodirovanie:</b> avtomaticheskoe opredelenie kharakteristik avto",
            "<b>Antifraud:</b> perceptual hash foto, deduplikatsiya teksta"
        ]

        for f in features:
            self.story.append(Paragraph(f"• {f}", self.styles['CustomBodyText']))

        self.story.append(PageBreak())

    def create_architecture(self):
        """Архитектура"""
        self.story.append(Paragraph("2. Arkhitektura sistemy", self.styles['SectionHead']))

        self.story.append(Paragraph("2.1. Struktura monorepo", self.styles['SubHead']))

        structure = """
        <b>apps/</b><br/>
        • web/ - Next.js 15 - publichnyy sayt<br/>
        • admin/ - Next.js - admin panel'<br/>
        • api/ - NestJS - REST API + WebSocket<br/>
        • worker/ - NestJS - fonovye zadachi (BullMQ)<br/>
        • bot-telegram/ - grammy.js - Telegram bot<br/>
        • mobile/ - React Native / Expo<br/>
        • mock-api/ - Mok API dlya razrabotki<br/>
        <br/>
        <b>packages/</b><br/>
        • ui/ - shadcn/ui + kastomnye komponenty<br/>
        • db/ - Prisma schema + migratsii<br/>
        • types/ - obshchie TypeScript tipy<br/>
        • validators/ - Zod skhemy (API kontrakty)<br/>
        • config/ - obshchie konfigi (ESLint, TS, Tailwind)
        """

        self.story.append(Paragraph(structure, self.styles['CustomBodyText']))
        self.story.append(PageBreak())

    def create_tech_stack(self):
        """Технологический стек"""
        self.story.append(Paragraph("3. Tekhnologicheskiy stek", self.styles['SectionHead']))

        data = [
            ['Sloy', 'Tekhnologiya', 'Versiya/Detali'],
            ['Frontend', 'Next.js (App Router)', '15.5+ s React 19'],
            ['', 'TypeScript', 'Strict mode'],
            ['', 'Tailwind CSS + shadcn/ui', 'Kastomnaya tema'],
            ['Backend', 'NestJS', '11+ na Fastify'],
            ['', 'Prisma ORM', '6.6+'],
            ['', 'PostgreSQL', '16'],
            ['', 'Redis', '7 (cache, queue, pub/sub)'],
            ['', 'BullMQ', 'Fonovye zadachi'],
            ['Poisk', 'Meilisearch', 'Full-text + fil\'try'],
            ['Khranilishche', 'MinIO (S3-compatible)', 'Media fayly'],
            ['Autentifikatsiya', 'JWT + Argon2id', 'Access 15m, Refresh 30d'],
            ['Verifikatsiya', 'Green API (WhatsApp)', 'OTP cherez WhatsApp'],
            ['Platezhi', 'YuKassa + Tinkoff', 'Webhook integratsiya'],
            ['Mobile', 'React Native (Expo)', 'Faza 3'],
            ['Monorepo', 'pnpm + Turborepo', 'Workspaces'],
        ]

        table = Table(data, colWidths=[3.5*cm, 6*cm, 7.5*cm])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1A1A1A')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), self.font_bold),
            ('FONTSIZE', (0, 0), (-1, 0), 11),
            ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#E2E8F0')),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('FONTNAME', (0, 1), (-1, -1), self.font_normal),
        ]))

        self.story.append(table)
        self.story.append(PageBreak())

    def create_database(self):
        """База данных"""
        self.story.append(Paragraph("4. Baza dannykh", self.styles['SectionHead']))

        self.story.append(Paragraph("4.1. Skhema PostgreSQL + Prisma", self.styles['SubHead']))

        text = """
        Baza dannykh sproektirovana s uchetom rasshireniya na universal'nuyu dosku ob\"yavleniy.
        Ispol'zuet PostgreSQL 16 s Prisma ORM dlya tipobezopasnykh zaprosov.
        """
        self.story.append(Paragraph(text, self.styles['CustomBodyText']))
        self.story.append(Spacer(1, 0.3*cm))

        data = [
            ['Tablitsa', 'Opisanie', 'Klyuchevye polya'],
            ['User', 'Pol\'zovateli sistemy', 'email, role, status, isDealer'],
            ['Listing', 'Ob\"yavleniya (avto/zapchasti)', 'kind, status, brandId, price, VIN'],
            ['ListingPhoto', 'Fotografii ob\"yavleniy', 'url, pHash, sortOrder'],
            ['Brand / Model', 'Spravochniki avto', 'slug, name, populyarnost\''],
            ['Category', 'Kategorii ob\"yavleniy', 'slug, attributesSchema, isActive'],
            ['Conversation', 'Chaty mezhdu pokupatel/prodavets', 'listingId, buyerId, sellerId'],
            ['Message', 'Soobshcheniya v chatakh', 'body, attachments, readAt'],
            ['Review', 'Otzyvy o prodavtsakh', 'rating, text, status'],
            ['Order', 'Platezhi (prodvizhenie)', 'tariffId, amountRub, status'],
            ['VerifiedPhone', 'Verifitsirovannye telefony', 'phone, verifiedVia (WhatsApp)'],
            ['DealerProfile', 'Profili dilerov/razborok', 'type, companyName, status'],
            ['ListingPartCompat', 'Sovmestimost\' zapchastey', 'listingId, brandId, modelId'],
        ]

        table = Table(data, colWidths=[4*cm, 6*cm, 7*cm])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E11D2B')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('FONTNAME', (0, 0), (-1, 0), self.font_bold),
            ('FONTSIZE', (0, 0), (-1, 0), 11),
            ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#F8FAFC')),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#CBD5E1')),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('FONTNAME', (0, 1), (-1, -1), self.font_normal),
        ]))

        self.story.append(table)
        self.story.append(PageBreak())

    def create_api_overview(self):
        """API обзор"""
        self.story.append(Paragraph("5. API i integratsii", self.styles['SectionHead']))

        self.story.append(Paragraph("5.1. REST API endpointy", self.styles['SubHead']))

        text = """
        API postroeno na NestJS + Fastify, sleduet REST printsipam i versioniruetsya (/v1).
        Vse endpointy zadokumentirovany v OpenAPI (Swagger UI na /docs).
        """
        self.story.append(Paragraph(text, self.styles['CustomBodyText']))
        self.story.append(Spacer(1, 0.3*cm))

        data = [
            ['Gruppa', 'Base Path', 'Opisanie'],
            ['Autentifikatsiya', '/auth/*', 'register, login, logout, refresh, password reset'],
            ['Verifikatsiya', '/verification/*', 'phone/start, phone/confirm (WhatsApp OTP)'],
            ['Katalog', '/catalog/*', 'brands, models, generations, regions, cities'],
            ['Kategorii', '/categories/*', 'derevo kategoriy, JSON-skhemy atributov'],
            ['Ob\'yavleniya', '/listings/*', 'CRUD, search, fil\'try, foto, prodvizhenie'],
            ['Poisk', '/search/*', 'suggest (avtokomplit), saved (sokhranen. poiski)'],
            ['Izbrannoe', '/me/favorites/*', 'dobavlenie/udalenie izbrannogo'],
            ['Chat', '/conversations/*', 'spisok dialogov, soobshcheniya, WebSocket'],
            ['Profil\'', '/me/*', 'tekushchiy pol\'zovatel\', nastroyki, uvedomleniya'],
            ['Pol\'zovateli', '/users/:id', 'publichnyy profil\', ob\'yavleniya, otzyvy'],
            ['Platezhi', '/billing/*', 'tarify, sozdanie zakazov, webhook ot YuKassa'],
            ['Moderatsiya', '/mod/*', 'ochered\', approve/reject, reporty (MODERATOR+)'],
            ['Adminka', '/admin/*', 'upravlenie katalogom, yuzerami, analitikoj (ADMIN+)'],
            ['VIN', '/vin/*', 'decode (WMI+NHTSA), recognize (OCR s foto)'],
            ['Zapchasti', '/parts/*', 'vehicle-by-vin (dlya formy sovmestimosti)'],
            ['Dilery', '/dealers', 'spisok dilerov s fil\'tratsiej po tipu i regionu'],
        ]

        table = Table(data, colWidths=[3.5*cm, 3.5*cm, 10*cm])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E11D2B')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('FONTNAME', (0, 0), (-1, 0), self.font_bold),
            ('FONTSIZE', (0, 0), (-1, 0), 10),
            ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#E2E8F0')),
            ('FONTSIZE', (0, 1), (-1, -1), 8),
            ('FONTNAME', (0, 1), (-1, -1), self.font_normal),
        ]))

        self.story.append(table)
        self.story.append(PageBreak())

    def create_summary(self):
        """Итоги"""
        self.story.append(Paragraph("6. Itogi i rekomendatsii", self.styles['SectionHead']))

        self.story.append(Paragraph("6.1. Sil\'nye storony proekta", self.styles['SubHead']))

        strengths = [
            "<b>Produmana arkhitektura:</b> monorepository s chetkim razdeleniem otvetstvennosti",
            "<b>Sovremennyy stek:</b> Next.js 15, NestJS 11, PostgreSQL 16, TypeScript strict",
            "<b>Gotovnost\' k masshtabirovaniyu:</b> Redis, Meilisearch, BullMQ",
            "<b>Bezopasnost\':</b> JWT + refresh rotation, Argon2id, rate limiting, fraud detection",
            "<b>Unikal\'nye fichi:</b> WhatsApp-verifikatsiya, VIN OCR, perceptual hash",
            "<b>Kachestvo koda:</b> ESLint strict, Prettier, tipobezo pasnost\' cherez Zod",
            "<b>Dokumentatsiya:</b> podrobnaya arkhitekturnaya dokumentatsiya, API kontrakty",
        ]

        for s in strengths:
            self.story.append(Paragraph(f"+ {s}", self.styles['CustomBodyText']))

        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("6.2. Oblasti dlya uluchsheniya", self.styles['SubHead']))

        improvements = [
            "<b>Pokrytie testami:</b> uvelichit\' % pokrytiya unit i e2e testov",
            "<b>Production deployment:</b> dockfayl'y gotovy, no net final\'nogo CI/CD",
            "<b>Monitoring:</b> nastroit\' Prometheus metriki i alerty v Grafana",
            "<b>Proizvoditel\'nost\':</b> profilirovanie medlennykh zaprosov, optimizatsiya N+1",
            "<b>SEO:</b> uluchshit\' schema.org razmetku, dobavit\' FAQ/stat\'i",
            "<b>Mobile:</b> zavershit\' React Native prilozheniya (apps/mobile v protsesse)",
            "<b>A/B testirovanie:</b> integratsiya s PostHog dlya eksperimentov",
        ]

        for i in improvements:
            self.story.append(Paragraph(f"-> {i}", self.styles['CustomBodyText']))

        self.story.append(Spacer(1, 0.5*cm))

        self.story.append(Paragraph("6.3. Zaklyuchenie", self.styles['SubHead']))

        conclusion = """
        Proekt <b>Avto05.ru</b> predstavlyaet soboy tekhnicheski zreluyu platformu s
        produmano arkhitekturoy, sovremennym stekom i unikal'nymi dlya regiona funktsiyami.
        Osnovnoy kod napisan kachestvenno, dokumentatsiya podrobnaya, zalozhen fundament
        dlya masshtabirovaniya.<br/><br/>

        <b>Tekushchee sostoyanie:</b> Faza 3 (80% gotovnosti). Do polnotsennogo zapuska ostaetsya:
        zavershit' UI zapchastey, vypustit' mobile prilozheniya, provesti nagruzochnoe
        testirovanie, nastroit' production infrastrukturu.<br/><br/>

        <b>Otsenka vremeni do zapuska:</b> 4-6 nedel' intensivnoy razrabotki + 2 nedeli
        zakrytogo beta-testirovaniya.<br/><br/>

        <b>Potentsial proekta:</b> pri pravil'noy marketingovoy strategii i fokuse na
        regional'nyy rynok, platforma mozhet zanyat' lidiruyushchuyu pozitsiyu v Dagestane
        i SKFO, gde federal'nye igroki (Auto.ru, Avito) ne adaptirovany pod mestnuyu spetsifiku.
        """

        self.story.append(Paragraph(conclusion, self.styles['CustomBodyText']))

    def generate(self):
        """Генерация PDF"""
        print("Sozdanie prezentatsii Avto05.ru...")

        self.create_title_page()
        self.create_overview()
        self.create_architecture()
        self.create_tech_stack()
        self.create_database()
        self.create_api_overview()
        self.create_summary()

        self.doc.build(self.story)

        print(f"Prezentatsiya uspeshno sozdana: {self.filename}")
        print(f"Razmer fayla: {os.path.getsize(self.filename) / 1024:.1f} KB")
        return self.filename

if __name__ == "__main__":
    presentation = Avto05Presentation()
    filename = presentation.generate()

    # Открываем в браузере
    import webbrowser
    import os
    filepath = os.path.abspath(filename)
    webbrowser.open('file://' + filepath)
    print(f"Otkryt v brauzere: {filepath}")
