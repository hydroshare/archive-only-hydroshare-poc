// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// the filter definitions of discovery-atlas/frontend/src/components/search-results/cd.search-results.vue,
// develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import { INITIAL_RANGE, MAX_YEAR, MIN_YEAR, sharingStatusOptions } from '../../constants'
import {
  DATA_COVERAGE_MIN,
  DATA_COVERAGE_RANGE,
  useSearchFilters,
} from '../../composables/useSearchFilters'
import { EnumHistoryTypes, EnumShortParams } from '../../types'
import { EnumFilterTypes, Filter, type ISearchFilters } from './filter'

/**
 * Creates the filters of the search page. The ranges are kept in `useSearchFilters`, so they are
 * remembered between visits.
 */
export function createSearchFilters(): ISearchFilters {
  const { publicationYear, dataCoverage, creationDate } = useSearchFilters()

  return {
    availability: new Filter({
      name: 'creativeWorkStatus',
      title: 'Availability',
      icon: 'mdi-lock-outline',
      urlLabel: EnumShortParams.AVAILABILITY,
      type: EnumFilterTypes.SELECT_MULTIPLE,
      options: sharingStatusOptions,
    }),
    contentType: new Filter({
      name: 'contentType',
      title: 'Content type',
      icon: 'mdi-card-multiple-outline',
      urlLabel: EnumShortParams.CONTENT_TYPE,
      type: EnumFilterTypes.SELECT_MULTIPLE,
      options: [
        { value: 'ToolResource', label: 'App Connector', logo: '' },
        { value: 'CollectionResource', label: 'Collection', logo: '' },
        { value: 'CSVLogicalFile', label: 'CSV Data', logo: '' },
        { value: 'FileSetLogicalFile', label: 'File Set Generic Data', logo: '' },
        { value: 'GeoFeatureLogicalFile', label: 'Geographic Feature (ESRI Shapefiles)', logo: '' },
        { value: 'GeoRasterLogicalFile', label: 'Geographic Raster', logo: '' },
        { value: 'ModelInstanceLogicalFile', label: 'Model Instance', logo: '' },
        { value: 'ModelProgramLogicalFile', label: 'Model Program', logo: '' },
        { value: 'NetCDFLogicalFile', label: 'Multidimensional (NetCDF)', logo: '' },
        { value: 'RefTimeseriesLogicalFile', label: 'Reference to Time Series', logo: '' },
        { value: 'CompositeResource', label: 'Resource', logo: '' },
        { value: 'GenericLogicalFile', label: 'Single File Generic Data', logo: '' },
        { value: 'TimeSeriesLogicalFile', label: 'Time Series', logo: '' },
      ],
    }),
    dataCoverage: new Filter({
      name: 'dataCoverage',
      title: 'Temporal coverage',
      icon: 'mdi-calendar-range',
      urlLabel: EnumShortParams.DATA_COVERAGE,
      type: EnumFilterTypes.RANGE,
      min: DATA_COVERAGE_MIN,
      max: MAX_YEAR,
      getter: () => dataCoverage.value,
      setter: (range) => {
        dataCoverage.value = range as [number, number]
      },
      clear: () => {
        dataCoverage.value = [...DATA_COVERAGE_RANGE]
      },
    }),
    creationDate: new Filter({
      name: 'dateCreated',
      title: 'Date created',
      icon: 'mdi-calendar-plus',
      urlLabel: EnumShortParams.CREATION_DATE,
      type: EnumFilterTypes.RANGE,
      min: MIN_YEAR,
      max: MAX_YEAR,
      getter: () => creationDate.value,
      setter: (range) => {
        creationDate.value = range as [number, number]
      },
      clear: () => {
        creationDate.value = [...INITIAL_RANGE]
      },
    }),
    publicationYear: new Filter({
      name: 'published',
      title: 'Publication year',
      icon: 'mdi-calendar-star-four-points',
      urlLabel: EnumShortParams.PUBLICATION_YEAR,
      type: EnumFilterTypes.RANGE,
      min: MIN_YEAR,
      max: MAX_YEAR,
      getter: () => publicationYear.value,
      setter: (range) => {
        publicationYear.value = range as [number, number]
      },
      clear: () => {
        publicationYear.value = [...INITIAL_RANGE]
      },
    }),
    subject: new Filter({
      title: 'Subject keywords',
      name: 'keyword',
      historyType: EnumHistoryTypes.SUBJECT,
      urlLabel: EnumShortParams.SUBJECT,
      type: EnumFilterTypes.STRING,
      icon: 'mdi-pen',
    }),
    creatorName: new Filter({
      name: 'creatorName',
      title: "Author/contributor's name",
      historyType: EnumHistoryTypes.CREATOR,
      urlLabel: EnumShortParams.AUTHOR_NAME,
      type: EnumFilterTypes.STRING,
      icon: 'mdi-account-outline',
    }),
    fundingFunderName: new Filter({
      name: 'fundingFunderName',
      title: 'Funder',
      historyType: EnumHistoryTypes.FUNDER,
      urlLabel: EnumShortParams.FUNDER,
      type: EnumFilterTypes.STRING,
      icon: 'mdi-domain',
    }),
  }
}
