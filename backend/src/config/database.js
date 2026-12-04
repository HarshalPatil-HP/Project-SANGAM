import { MongoClient } from 'mongodb';

export function createDatabase(uri, name) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
  return {
    db: client.db(name),
    transaction: (work) => client.withSession((session) =>
      session.withTransaction(() => work({ session }), { writeConcern: { w: 'majority' } })),
    async check() {
      const topology = await client.db(name).command({ hello: 1 }, { timeoutMS: 3000 });
      if (!topology.setName && topology.msg !== 'isdbgrid') {
        throw new Error('MongoDB must support transactions');
      }
      await client.db(name).command({ ping: 1 }, { timeoutMS: 3000 });
    },
    close: () => client.close(),
  };
}
