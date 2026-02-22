import { Alert, List, ListItem, Typography } from '@mui/material';
import { useEffect } from 'react';
import { useDataTable } from '../hooks/useDataTable';
import {
  useConfig,
  useDataActions,
  useIsConfigLoading,
  useUploadedDataTableFileName,
  useConfigOptions,
  useUploadedDataDictionary,
  useUploadValidation,
} from '../stores/data';
import { UploadInstructions } from '../utils/instructions';
import ConfigCard from './ConfigCard';
import DataDictionaryPreview from './DataDictionaryPreview';
import DataTablePreview from './DataTablePreview';
import Instruction from './Instruction';
import UploadCard from './UploadCard';

interface UploadProps {
  disableConfig: boolean;
}

function Upload({ disableConfig }: UploadProps) {
  const dataTable = useDataTable();
  const { fileName, dataDictionary } = useUploadedDataDictionary();
  const uploadedDataTableFileName = useUploadedDataTableFileName();
  const {
    appFetchesConfigOptions,
    userSelectsConfig,
    userUploadsDataTableFile,
    reset,
    userUploadsDataDictionaryFile,
  } = useDataActions();
  const configOptions = useConfigOptions();
  const selectedConfig = useConfig();
  const isConfigLoading = useIsConfigLoading();
  const { dataTableErrors, dataTableWarnings, dataDictionaryWarnings } = useUploadValidation();

  const isDataTableEmpty = Object.keys(dataTable).length === 0;

  const handleDataTableFileUpload = (file: File) => {
    reset();
    userUploadsDataTableFile(file);
  };

  useEffect(() => {
    const loadConfigs = async () => {
      await appFetchesConfigOptions();
    };
    loadConfigs();
  }, [appFetchesConfigOptions]);

  useEffect(() => {
    if (selectedConfig) return;
    userSelectsConfig('Neurobagel');
  }, [selectedConfig, userSelectsConfig]);

  return (
    <div className="flex flex-col items-center gap-8" data-config-loading={isConfigLoading}>
      <div className="w-full max-w-[1024px]">
        <Instruction title="Upload" className="mb-2">
          <UploadInstructions />
        </Instruction>
      </div>
      {dataTableErrors.length > 0 && (
        <Alert severity="error" className="w-full max-w-[1024px]" data-cy="upload-datatable-errors-alert">
          <Typography variant="subtitle1" className="mb-2 font-bold">
            Data table validation failed
          </Typography>
          <List className="list-disc pl-6" data-cy="upload-datatable-errors-list">
            {dataTableErrors.map((issue) => (
              <ListItem key={`${issue.code}-${issue.message}`} className="list-item">
                <Typography variant="body2">
                  {issue.message}
                  {issue.details?.length ? ` (${issue.details.join(', ')})` : ''}
                </Typography>
              </ListItem>
            ))}
          </List>
        </Alert>
      )}
      {dataTableWarnings.length > 0 && (
        <Alert
          severity="warning"
          className="w-full max-w-[1024px]"
          data-cy="upload-datatable-warnings-alert"
        >
          <Typography variant="subtitle1" className="mb-2 font-bold">
            Data table warnings
          </Typography>
          <List className="list-disc pl-6" data-cy="upload-datatable-warnings-list">
            {dataTableWarnings.map((issue) => (
              <ListItem key={`${issue.code}-${issue.message}`} className="list-item">
                <Typography variant="body2">
                  {issue.message}
                  {issue.details?.length ? ` (${issue.details.join(', ')})` : ''}
                </Typography>
              </ListItem>
            ))}
          </List>
        </Alert>
      )}
      {dataDictionaryWarnings.length > 0 && (
        <Alert
          severity="warning"
          className="w-full max-w-[1024px]"
          data-cy="upload-datadictionary-warnings-alert"
        >
          <Typography variant="subtitle1" className="mb-2 font-bold">
            Data dictionary warnings
          </Typography>
          <List className="list-disc pl-6" data-cy="upload-datadictionary-warnings-list">
            {dataDictionaryWarnings.map((issue) => (
              <ListItem key={`${issue.code}-${issue.message}`} className="list-item">
                <Typography variant="body2">
                  {issue.message}
                  {issue.details?.length ? ` (${issue.details.join(', ')})` : ''}
                </Typography>
              </ListItem>
            ))}
          </List>
        </Alert>
      )}
      {disableConfig ? null : (
        <ConfigCard
          title="Configuration"
          options={configOptions}
          value={selectedConfig}
          isLoading={isConfigLoading}
          onChange={(value) => userSelectsConfig(value)}
        />
      )}
      <UploadCard
        id="datatable"
        title="Data Table"
        FileUploaderDisplayText="Upload your tabular phenotypic .tsv file (required)"
        allowedFileType=".tsv"
        uploadedFileName={uploadedDataTableFileName}
        onFileUpload={handleDataTableFileUpload}
        previewComponent={<DataTablePreview dataTable={dataTable} />}
        diableFileUploader={isConfigLoading}
      />
      <UploadCard
        id="datadictionary"
        title="Data Dictionary"
        FileUploaderDisplayText="Upload your data dictionary .json file (optional)"
        allowedFileType=".json"
        uploadedFileName={fileName}
        onFileUpload={userUploadsDataDictionaryFile}
        previewComponent={<DataDictionaryPreview dataDictionary={dataDictionary} />}
        diableFileUploader={isDataTableEmpty || isConfigLoading}
        FileUploaderToolTipContent={isDataTableEmpty ? 'Please upload a data table first' : ''}
      />
    </div>
  );
}

export default Upload;
