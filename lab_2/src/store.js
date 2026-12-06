const users = [];
const categories = [];
const records = [];

const nextIds = {
    users: 1,
    categories: 1,
    records: 1
};

function getNextId(entity) {
    const id = nextIds[entity];
    nextIds[entity] += 1;

    return id;
}

module.exports = {
    users,
    categories,
    records,
    getNextId
};
