'use strict';

const PrismaPkg = require('@prisma/client');

const createClient = () =>
  new PrismaPkg.PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'warn', 'error']
        : ['warn', 'error'],
  });

const prisma = globalThis.__avto05_prisma__ ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__avto05_prisma__ = prisma;
}

exports.prisma = prisma;
exports.default = prisma;
exports.Prisma = PrismaPkg.Prisma;
exports.PrismaClient = PrismaPkg.PrismaClient;
exports.UserRole = PrismaPkg.UserRole;
exports.UserStatus = PrismaPkg.UserStatus;
exports.OtpPurpose = PrismaPkg.OtpPurpose;
exports.OtpChannel = PrismaPkg.OtpChannel;
exports.VerificationStatus = PrismaPkg.VerificationStatus;
exports.DealerStatus = PrismaPkg.DealerStatus;
exports.BodyType = PrismaPkg.BodyType;
exports.FuelType = PrismaPkg.FuelType;
exports.Transmission = PrismaPkg.Transmission;
exports.DriveType = PrismaPkg.DriveType;
exports.ListingStatus = PrismaPkg.ListingStatus;
exports.PromotionType = PrismaPkg.PromotionType;
exports.PtsType = PrismaPkg.PtsType;
exports.Condition = PrismaPkg.Condition;
exports.Currency = PrismaPkg.Currency;
exports.ReviewType = PrismaPkg.ReviewType;
exports.ReviewStatus = PrismaPkg.ReviewStatus;
exports.ReportStatus = PrismaPkg.ReportStatus;
exports.OrderStatus = PrismaPkg.OrderStatus;
// [track-K]
exports.BlacklistType = PrismaPkg.BlacklistType;
exports.FraudReportType = PrismaPkg.FraudReportType;
exports.FraudReportSeverity = PrismaPkg.FraudReportSeverity;
exports.FraudReportStatus = PrismaPkg.FraudReportStatus;
