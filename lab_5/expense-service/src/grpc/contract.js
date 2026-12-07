const path = require("node:path");
const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");

const protoPath = process.env.AUTH_PROTO_PATH ||
    path.resolve(__dirname, "../../../proto/auth.proto");

const packageDefinition = protoLoader.loadSync(protoPath, {
    keepCase: true,
    defaults: true
});

const { auth } = grpc.loadPackageDefinition(packageDefinition);

module.exports = auth.AuthService;
