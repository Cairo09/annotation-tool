describe('Data table validation regression', () => {
  beforeEach(() => {
    // Mock failed GitHub API requests to force fallback to local configs
    cy.intercept('GET', '**/api.github.com/repos/**', { forceNetworkError: true });
    cy.intercept('GET', '**/raw.githubusercontent.com/**', { forceNetworkError: true });

    cy.visit('http://localhost:5173');
    cy.get('[data-cy="next-button"]').click();
    cy.get('[data-cy="config-card-dropdown"]', { timeout: 10000 }).should('be.visible');
    cy.get('[data-config-loading="false"]').should('exist');
  });

  it('blocks upload for non-.tsv files', () => {
    cy.get('[data-cy="datatable-upload-input"]').selectFile(
      {
        contents: Buffer.from('participant_id\tage\nsub-001\t25'),
        fileName: 'participants.txt',
        mimeType: 'text/plain',
      },
      { force: true }
    );

    cy.get('[data-cy="upload-datatable-errors-alert"]').should('be.visible');
    cy.get('[data-cy="upload-datatable-errors-list"]').should('contain', '.tsv');
    cy.get('[data-cy="next-button"]').should('be.disabled');
  });

  it('blocks upload for duplicate column names', () => {
    cy.get('[data-cy="datatable-upload-input"]').selectFile(
      {
        contents: Buffer.from('age\tage\n25\t30'),
        fileName: 'participants.tsv',
        mimeType: 'text/tab-separated-values',
      },
      { force: true }
    );

    cy.get('[data-cy="upload-datatable-errors-alert"]').should('be.visible');
    cy.get('[data-cy="upload-datatable-errors-list"]').should('contain', 'duplicate column names');
    cy.get('[data-cy="next-button"]').should('be.disabled');
  });

  it('warns on empty rows/columns but allows workflow to continue', () => {
    cy.get('[data-cy="datatable-upload-input"]').selectFile(
      {
        contents: Buffer.from('participant_id\tempty_col\nsub-001\t\n\nsub-002\t'),
        fileName: 'participants.tsv',
        mimeType: 'text/tab-separated-values',
      },
      { force: true }
    );

    cy.get('[data-cy="upload-datatable-warnings-alert"]').should('be.visible');
    cy.get('[data-cy="upload-datatable-warnings-list"]').should('contain', 'empty row');
    cy.get('[data-cy="upload-datatable-warnings-list"]').should('contain', 'empty column');

    cy.get('[data-cy="next-button"]').should('not.be.disabled').click();
    cy.get('[data-cy="0-column-annotation-card"]').should('be.visible');
  });

  it('warns when uploaded dictionary has levels not present in TSV', () => {
    const dataDictionaryContent = {
      diagnosis: {
        Description: 'Diagnosis',
        Levels: {
          pd: { Description: 'PD' },
          hc: { Description: 'HC' },
          old: { Description: 'Legacy' },
        },
      },
    };

    cy.get('[data-cy="datatable-upload-input"]').selectFile(
      {
        contents: Buffer.from('participant_id\tdiagnosis\nsub-001\tpd\nsub-002\thc'),
        fileName: 'participants.tsv',
        mimeType: 'text/tab-separated-values',
      },
      { force: true }
    );

    cy.get('[data-cy="datadictionary-upload-input"]').selectFile(
      {
        contents: Buffer.from(JSON.stringify(dataDictionaryContent, null, 2)),
        fileName: 'participants.json',
        mimeType: 'application/json',
      },
      { force: true }
    );

    cy.get('[data-cy="upload-datadictionary-warnings-alert"]').should('be.visible');
    cy.get('[data-cy="upload-datadictionary-warnings-list"]').should('contain', 'old');
  });
});
