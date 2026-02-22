import Upload from '../../src/components/Upload';
import { useDataStore } from '../../src/stores/data';
import { ValidationIssueCode } from '../../src/utils/internal_types';

const props = {
  disableConfig: false,
};

describe('Upload', () => {
  beforeEach(() => {
    useDataStore.getState().actions.reset();
    useDataStore.setState((state) => ({
      ...state,
      uploadValidation: {
        dataTableErrors: [],
        dataTableWarnings: [],
        dataDictionaryWarnings: [],
      },
    }));
  });

  it('should render correctly', () => {
    cy.mount(<Upload disableConfig={props.disableConfig} />);
    cy.contains('Upload');
    cy.get('[data-cy="config-card"]').should('be.visible');
  });
  it('should not render ConfigCard when disableConfig is false', () => {
    cy.mount(<Upload disableConfig />);
    cy.contains('Upload');
    cy.get('[data-cy="config-card"]').should('not.exist');
  });

  it('should render data table validation errors', () => {
    useDataStore.setState((state) => ({
      ...state,
      uploadValidation: {
        dataTableErrors: [
          {
            code: ValidationIssueCode.nonTsvFile,
            message: 'Must be .tsv',
          },
        ],
        dataTableWarnings: [],
        dataDictionaryWarnings: [],
      },
    }));

    cy.mount(<Upload disableConfig={props.disableConfig} />);
    cy.get('[data-cy="upload-datatable-errors-alert"]').should('be.visible');
    cy.get('[data-cy="upload-datatable-errors-list"]').should('contain', 'Must be .tsv');
  });

  it('should render data table validation warnings', () => {
    useDataStore.setState((state) => ({
      ...state,
      uploadValidation: {
        dataTableErrors: [],
        dataTableWarnings: [
          {
            code: ValidationIssueCode.emptyRows,
            message: 'Contains empty rows',
          },
        ],
        dataDictionaryWarnings: [],
      },
    }));

    cy.mount(<Upload disableConfig={props.disableConfig} />);
    cy.get('[data-cy="upload-datatable-warnings-alert"]').should('be.visible');
    cy.get('[data-cy="upload-datatable-warnings-list"]').should('contain', 'Contains empty rows');
  });

  it('should render data dictionary dropped levels warnings', () => {
    useDataStore.setState((state) => ({
      ...state,
      uploadValidation: {
        dataTableErrors: [],
        dataTableWarnings: [],
        dataDictionaryWarnings: [
          {
            code: ValidationIssueCode.droppedDictionaryLevels,
            message: 'Dropped stale levels',
            details: ['old_level'],
          },
        ],
      },
    }));

    cy.mount(<Upload disableConfig={props.disableConfig} />);
    cy.get('[data-cy="upload-datadictionary-warnings-alert"]').should('be.visible');
    cy.get('[data-cy="upload-datadictionary-warnings-list"]').should('contain', 'old_level');
  });
});
