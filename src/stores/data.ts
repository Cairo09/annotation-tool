import { produce, current } from 'immer';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import {
  fetchAvailableConfigs,
  fetchConfig,
  convertStandardizedVariables,
  convertStandardizedTerms,
  convertStandardizedFormats,
  readFile,
  parseTsvContent,
  applyDataDictionaryToColumns,
  applyDataTypeToColumn,
  isTsvFileName,
  findDuplicateHeaders,
  findCompletelyEmptyColumns,
  findDroppedDictionaryLevels,
} from '../utils/data-utils';
import {
  Columns,
  DataDictionary,
  DataType,
  VariableType,
  DataStore,
  UploadValidationState,
  ValidationIssue,
  ValidationIssueCode,
} from '../utils/internal_types';

const initialUploadValidationState: UploadValidationState = {
  dataTableErrors: [],
  dataTableWarnings: [],
  dataDictionaryWarnings: [],
};

const initialState = {
  columns: {},
  standardizedVariables: {},
  standardizedTerms: {},
  standardizedFormats: {},
  uploadedDataTableFileName: null,
  config: '',
  configOptions: [],
  isConfigLoading: false,
  uploadedDataDictionary: {
    fileName: '',
    dataDictionary: {},
  },
  uploadValidation: initialUploadValidationState,
};

const useDataStore = create<DataStore>()((set, get) => ({
  ...initialState,
  actions: {
    loadConfig: async (configName: string) => {
      set({ config: configName });
    },
    appFetchesConfigOptions: async () => {
      try {
        const availableConfigs = await fetchAvailableConfigs();
        set({ configOptions: availableConfigs });
      } catch (error) {
        // TODO: show a notif error
        set({ configOptions: [] });
      }
    },
    userSelectsConfig: async (userSelectedConfig: string | null) => {
      if (userSelectedConfig) {
        set({ isConfigLoading: true });

        try {
          const { config, termsData } = await fetchConfig(userSelectedConfig);
          const variableNameSpacePrefix = config.namespace_prefix;

          const standardizedVariables = convertStandardizedVariables(
            config.standardized_variables,
            variableNameSpacePrefix
          );

          const standardizedTerms = convertStandardizedTerms(
            termsData,
            config.standardized_variables,
            variableNameSpacePrefix
          );

          const standardizedFormats = convertStandardizedFormats(
            config.standardized_variables,
            variableNameSpacePrefix
          );

          set({
            config: userSelectedConfig,
            standardizedVariables,
            standardizedTerms,
            standardizedFormats,
          });
        } catch (error) {
          // TODO: show a notif error
          // The fallback is already handled in fetchConfig, so if we get here,
          // both remote and default config failed
        }

        set({ isConfigLoading: false });
      }
    },

    userUploadsDataTableFile: async (dataTableFile: File) => {
      try {
        const content = await readFile(dataTableFile);
        const { headers, data, emptyRowCount = 0 } = parseTsvContent(content);
        const dataTableErrors: ValidationIssue[] = [];
        const dataTableWarnings: ValidationIssue[] = [];

        if (!isTsvFileName(dataTableFile.name)) {
          dataTableErrors.push({
            code: ValidationIssueCode.nonTsvFile,
            message: `The uploaded file "${dataTableFile.name}" must be a .tsv file.`,
          });
        }

        const duplicateHeaders = findDuplicateHeaders(headers);
        if (duplicateHeaders.length > 0) {
          dataTableErrors.push({
            code: ValidationIssueCode.duplicateColumnNames,
            message: 'The uploaded data table has duplicate column names.',
            details: duplicateHeaders,
          });
        }

        if (emptyRowCount > 0) {
          dataTableWarnings.push({
            code: ValidationIssueCode.emptyRows,
            message: `The uploaded data table contains ${emptyRowCount} completely empty row(s).`,
          });
        }

        const emptyColumns = findCompletelyEmptyColumns(headers, data);
        if (emptyColumns.length > 0) {
          dataTableWarnings.push({
            code: ValidationIssueCode.emptyColumns,
            message: 'The uploaded data table contains completely empty column(s).',
            details: emptyColumns,
          });
        }

        if (dataTableErrors.length > 0) {
          set({
            columns: {},
            uploadedDataTableFileName: null,
            uploadValidation: {
              dataTableErrors,
              dataTableWarnings,
              dataDictionaryWarnings: [],
            },
          });
          return;
        }

        const columns: Columns = {};

        headers.forEach((header, index) => {
          const columnId = index.toString();
          const allValues = data.map((row) => row[index] || '');

          columns[columnId] = {
            id: columnId,
            name: header,
            allValues,
          };
        });

        set({
          columns,
          uploadedDataTableFileName: dataTableFile.name,
          uploadValidation: {
            dataTableErrors: [],
            dataTableWarnings,
            dataDictionaryWarnings: [],
          },
        });
      } catch (error) {
        // TODO: show a notif error
        set({
          columns: {},
          uploadedDataTableFileName: null,
          uploadValidation: initialUploadValidationState,
        });
      }
    },
    userUploadsDataDictionaryFile: async (dataDictionaryFile: File) => {
      try {
        const content = await readFile(dataDictionaryFile);
        const dataDictionary: DataDictionary = JSON.parse(content);

        const {
          columns,
          standardizedVariables,
          standardizedTerms,
          standardizedFormats,
          uploadValidation,
        } = get();

        const updatedColumns = applyDataDictionaryToColumns(
          columns,
          dataDictionary,
          standardizedVariables,
          standardizedTerms,
          standardizedFormats
        );
        const dataDictionaryWarnings = findDroppedDictionaryLevels(columns, dataDictionary);

        set({
          columns: updatedColumns,
          uploadedDataDictionary: {
            fileName: dataDictionaryFile.name,
            dataDictionary,
          },
          uploadValidation: {
            ...uploadValidation,
            dataDictionaryWarnings,
          },
        });
      } catch (error) {
        // TODO: show a notif error
        const { uploadValidation } = get();
        set({
          uploadedDataDictionary: {
            fileName: '',
            dataDictionary: {},
          },
          uploadValidation: {
            ...uploadValidation,
            dataDictionaryWarnings: [],
          },
        });
      }
    },
    userUpdatesColumnDescription: (columnID: string, description: string | null) => {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          draft[columnID].description = description;
        }),
      }));
    },

    userUpdatesColumnDataType(columnID, dataType) {
      set((state) => {
        const column = state.columns[columnID];
        const updatedColumn = applyDataTypeToColumn(column, dataType, column.allValues);

        return {
          columns: produce(state.columns, (draft) => {
            draft[columnID] = updatedColumn;
          }),
        };
      });
    },

    userUpdatesColumnStandardizedVariable(columnID, standardizedVariableId) {
      const { standardizedVariables } = get();

      set((state) => ({
        columns: produce(state.columns, (draft) => {
          draft[columnID].standardizedVariable = standardizedVariableId;

          // Handle isPartOf for multi-column measures
          const standardizedVariable = standardizedVariableId
            ? standardizedVariables[standardizedVariableId]
            : null;

          if (standardizedVariable?.is_multi_column_measure) {
            // When setting to a multi-column measure, initialize isPartOf if it doesn't exist
            if (!draft[columnID].isPartOf) {
              draft[columnID].isPartOf = '';
            }
          } else if (draft[columnID].isPartOf !== undefined) {
            // Remove isPartOf when changing from multi-column measure to something else
            delete draft[columnID].isPartOf;
          }

          // Apply data type from standardized variable if available
          if (standardizedVariable) {
            const variableType = standardizedVariable.variable_type;
            let dataType: DataType | null = null;

            if (variableType === VariableType.categorical) {
              dataType = DataType.categorical;
            } else if (variableType === VariableType.continuous) {
              dataType = DataType.continuous;
            }

            const columnWithDataType = applyDataTypeToColumn(
              current(draft[columnID]),
              dataType,
              state.columns[columnID].allValues
            );
            draft[columnID] = columnWithDataType;
          }
        }),
      }));
    },

    userUpdatesColumnToCollectionMapping(columnID, termId) {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          if (termId) {
            draft[columnID].isPartOf = termId;
          } else {
            delete draft[columnID].isPartOf;
          }
        }),
      }));
    },

    userCreatesCollection(termId) {
      set((state) => ({
        standardizedTerms: produce(state.standardizedTerms, (draft) => {
          if (draft[termId]) {
            draft[termId].collectionCreatedAt = Date.now().toString();
          }
        }),
      }));
    },

    userDeletesCollection(termId) {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          Object.entries(draft).reduce((acc, [columnId, column]) => {
            if (column.isPartOf === termId) {
              delete draft[columnId].isPartOf;
            }
            return acc;
          }, null as null);
        }),
        standardizedTerms: produce(state.standardizedTerms, (draft) => {
          if (draft[termId]) {
            draft[termId].collectionCreatedAt = undefined;
          }
        }),
      }));
    },

    userUpdatesValueDescription(columnID, value, description) {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          const column = draft[columnID];
          // Guard against missing columns or removed levels (e.g., toggled to missing).
          if (!column?.levels?.[value]) {
            return;
          }

          // Skip updates for values currently marked as missing.
          if (column.missingValues?.includes(value)) {
            return;
          }

          column.levels[value].description = description;
        }),
      }));
    },

    userUpdatesValueStandardizedTerm(columnID, value, termId) {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          if (!draft[columnID].levels || !draft[columnID].levels[value]) {
            return;
          }

          draft[columnID].levels[value].standardizedTerm = termId ?? '';
        }),
      }));
    },

    userUpdatesColumnUnits(columnID, units) {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          draft[columnID].units = units;
        }),
      }));
    },

    userUpdatesColumnMissingValues(columnID, value, isMissing) {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          const column = draft[columnID];
          if (!column) {
            return;
          }

          const existingMissingValues = column.missingValues ?? [];
          const updatedMissingValues = isMissing
            ? Array.from(new Set([...existingMissingValues, value]))
            : existingMissingValues.filter((missingValue) => missingValue !== value);

          column.missingValues = updatedMissingValues;

          if (column.dataType === DataType.categorical && column.levels) {
            if (isMissing) {
              delete column.levels[value];
            } else if (!column.levels[value]) {
              column.levels[value] = {
                description: '',
                standardizedTerm: '',
              };
            }
          }
        }),
      }));
    },

    userUpdatesColumnFormat(columnID, formatId) {
      set((state) => ({
        columns: produce(state.columns, (draft) => {
          draft[columnID].format = formatId ?? undefined;
        }),
      }));
    },

    reset: () => {
      set((state) => ({
        ...initialState,
        // Preserve config-related state
        config: state.config,
        configOptions: state.configOptions,
        isConfigLoading: state.isConfigLoading,
        standardizedVariables: state.standardizedVariables,
        standardizedTerms: state.standardizedTerms,
        standardizedFormats: state.standardizedFormats,
      }));
    },
  },
}));

export const useColumns = () => useDataStore((state) => state.columns);
export const useStandardizedVariables = () => useDataStore((state) => state.standardizedVariables);
export const useStandardizedTerms = () => useDataStore((state) => state.standardizedTerms);
export const useStandardizedFormats = () => useDataStore((state) => state.standardizedFormats);
export const useUploadedDataTableFileName = () =>
  useDataStore((state) => state.uploadedDataTableFileName);
export const useUploadedDataDictionary = () =>
  useDataStore((state) => state.uploadedDataDictionary);
export const useUploadValidation = () => useDataStore((state) => state.uploadValidation);
export const useIsConfigLoading = () => useDataStore((state) => state.isConfigLoading);
export const useConfig = () => useDataStore((state) => state.config);
export const useConfigOptions = () => useDataStore((state) => state.configOptions);
export const useDataActions = () => useDataStore((state) => state.actions);

// Export the raw store for testing purposes
export { useDataStore };

export default devtools(useDataStore);
