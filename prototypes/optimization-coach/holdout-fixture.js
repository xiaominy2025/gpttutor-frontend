import { strToU8, zipSync } from 'fflate';

export function holdoutWorkbook() {
  const xml = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const sheet = contents => '<worksheet xmlns="' + xml + '"><sheetData>' + contents + '</sheetData></worksheet>';
  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      ['1', '2'].map(n => '<Override PartName="/xl/worksheets/sheet' + n +
        '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>',
    '_rels/.rels': '<Relationships xmlns="' + packageRelationships + '"><Relationship Id="rId1" Type="' +
      relationships + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<workbook xmlns="' + xml + '" xmlns:r="' + relationships + '"><sheets>' +
      '<sheet name="Weekend plan" sheetId="1" r:id="rId1"/><sheet name="Shift\'s data" sheetId="2" r:id="rId2"/>' +
      '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="' + packageRelationships + '">' +
      ['1', '2'].map(n => '<Relationship Id="rId' + n + '" Type="' + relationships +
        '/worksheet" Target="worksheets/sheet' + n + '.xml"/>').join('') + '</Relationships>',
    'xl/worksheets/sheet1.xml': sheet(
      '<row r="18"><c r="P18"><f>13*\'Shift\'\'s data\'!$K$89+5*\'Shift\'\'s data\'!K90</f><v>15</v></c></row>' +
      '<row r="19"><c r="P19"><f>(\'Shift\'\'s data\'!K89-2)*(\'Shift\'\'s data\'!K89-2)</f><v>4</v></c></row>' +
      '<row r="31"><c r="G31"><f>3*\'Shift\'\'s data\'!K89+\'Shift\'\'s data\'!K90</f><v>3</v></c></row>' +
      '<row r="32"><c r="G32"><f>ABS(\'Shift\'\'s data\'!K89)</f><v>0</v></c></row>'),
    'xl/worksheets/sheet2.xml': sheet('<row r="89"><c r="K89"><v>0</v></c></row><row r="90"><c r="K90"><v>3</v></c></row>'),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, content]) => [name, strToU8(content)])));
}
