import { Module } from '@nestjs/common';
import { LegalDocumentBuilderService } from './legal-document-builder.service';
import { LegalPdfService } from './legal-pdf.service';

@Module({
  providers: [LegalDocumentBuilderService, LegalPdfService],
  exports: [LegalDocumentBuilderService, LegalPdfService],
})
export class LegalCoreModule {}
