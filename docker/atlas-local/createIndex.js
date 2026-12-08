// Creates the fuzzy_search Atlas Search index in the local Atlas container.
//
// Adapted from hs_discover/search_indexes/createIndex.js in https://github.com/hydroshare/hydroshare
// (develop, commit 4529dc3c4). fuzzy_search.json, next to this file, is copied unchanged from the
// same directory. Run it with: make local-atlas-index
//
// The database and collection names match the defaults in .env.example. The script can be run
// again: it does nothing if the index already exists.

const fs = require("fs");
const indexDefinition = JSON.parse(fs.readFileSync("/atlas-local/fuzzy_search.json", "utf8"));

const dbName = "hydrosharebeta";
const collName = "discovery";
const indexName = "fuzzy_search";

const database = db.getSiblingDB(dbName);
if (!database.getCollectionNames().includes(collName)) {
    database.createCollection(collName, {});
}
const collection = database.getCollection(collName);

if (collection.getSearchIndexes(indexName).length > 0) {
    print(`Search index ${indexName} already exists on ${dbName}.${collName}`);
} else {
    const result = collection.createSearchIndex({
        name: indexName,
        definition: indexDefinition
    });
    print(`Created search index ${result} on ${dbName}.${collName}`);
}
