import { MockDataSource } from '../client/src/data/MockDataSource';
import { runContractSuite } from './contractSuite';

runContractSuite('MockDataSource', async () => ({ ds: new MockDataSource() }));