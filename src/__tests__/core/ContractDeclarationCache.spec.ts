import { z } from 'zod';
import { declarationOf } from '../../core/ContractDeclaration.js';
import { defineCrud } from '../../interfaces/ICrudContract.js';
import { globalContractRegistry } from '../../interfaces/IToolContract.js';

/**
 * A contract's JSON Schemas are made once (SUR-473): made anew on every description, api.surfdns.net's 1,785 calls
 * held a node's one thread about 3 s each time. What depends on more than the schema, a collection's hidden fields,
 * is still applied each time.
 */
const RecordSchema = z.object({ name: z.string(), secretKey: z.string().optional() });
const common = { dependencies: [], filePath: 'src/__tests__/core/ContractDeclarationCache.spec.ts', permissions: [] };
const visibility: { get: 'public'; create: 'public' } = { get: 'public', create: 'public' };

function contractOf(key: string): NonNullable<ReturnType<typeof globalContractRegistry.get>> {
    const contract = globalContractRegistry.get(key);

    if (contract === undefined) throw new Error(`${key} is not registered`);

    return contract;
}

describe('a contract\'s declaration, described again', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    afterAll(() => warn.mockRestore());

    it('makes its JSON Schemas once, and gives each caller its own copy to change', () => {
        defineCrud('cachedrecord', RecordSchema, { ...common, visibility });

        const contract = contractOf('cachedrecord.create');
        const first = declarationOf(contract);
        const second = declarationOf(contract);

        // The schema's parts are the ones made the first time: not made again.
        expect(second?.input.properties).toBe(first?.input.properties);

        // A caller changing its copy changes no one else's.
        if (first !== undefined) first.input.added = true;

        expect(declarationOf(contract)?.input).not.toHaveProperty('added');
    });

    it('still leaves out a field a later copy of the collection hides, though its schema was made before', () => {
        defineCrud('cachedhidden', RecordSchema, { ...common, visibility });

        const contract = contractOf('cachedhidden.get');

        expect(JSON.stringify(declarationOf(contract)?.output)).toContain('secretKey');

        defineCrud('cachedhidden', RecordSchema, { ...common, visibility, hidden: ['secretKey'] });

        expect(JSON.stringify(declarationOf(contract)?.output)).not.toContain('secretKey');
        expect(JSON.stringify(declarationOf(contract)?.output)).toContain('"name"');
    });
});
