import Handlebars from 'handlebars';
import { readFileSync } from 'fs';
import { join } from 'path';

// Load template code directly to check if the error is inside Handlebars.compile
try {
   const htmlTemplateSource = `<!DOCTYPE html>
<html lang="en">
  <body>
    <h1>Diagnostic Report</h1>
    <p>Generated at: {{generatedAt}}</p>

    <div class="section">
      <h2>Patient Information</h2>
      <table>
        <tr>
          <td class="label">Name</td>
          <td>{{patient.name}}</td>
        </tr>
      </table>
    </div>
  </body>
</html>`;
   const htmlTemplate = Handlebars.compile(htmlTemplateSource);
   console.log("Compilation success", htmlTemplate({ generatedAt: "2026", patient: { name: "John" } }));

   const pdfExport = await import('./src/utils/pdfExport.js').catch(e => console.log('pdfExport import error', e));
   if (pdfExport) {
     const html = pdfExport.generateHtml('patient-report-print.hbs', {
        generatedAt: "2026", 
        patient: { name: "John", age: "10y", address: "ABC", phone: "123" },
        case: { service_type: "CT" },
        report: { content: "Test", type: "other" },
        doctor: { name: "Doc" }
     });
     console.log("PDF generation success! Length:", html.length);
   }

} catch(e) {
  console.log("Handlebar error: ", e);
}

