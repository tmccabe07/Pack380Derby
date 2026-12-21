import { csvCell, toCsv } from './csv';

describe('csvCell', () => {
  it('leaves plain text and numbers alone', () => {
    expect(csvCell('Cally')).toBe('Cally');
    expect(csvCell(5)).toBe('5');
  });

  it('writes null and undefined as empty', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });

  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Smith, Jo')).toBe('"Smith, Jo"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('a\nb')).toBe('"a\nb"');
  });

  it('defuses text a spreadsheet would run as a formula', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('@home')).toBe("'@home");
    expect(csvCell('-1+1')).toBe("'-1+1");
  });

  it('does not change a negative number', () => {
    expect(csvCell(-3)).toBe('-3');
  });
});

describe('toCsv', () => {
  it('writes a header and rows with CRLF line ends after a BOM', () => {
    expect(
      toCsv(
        ['id', 'name'],
        [
          [1, 'A'],
          [2, 'B, C'],
        ],
      ),
    ).toBe('﻿id,name\r\n1,A\r\n2,"B, C"\r\n');
  });
});
