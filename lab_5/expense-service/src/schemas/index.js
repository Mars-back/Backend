const { z } = require("zod");
const { ApiError } = require("../middleware/errorHandler");

const idSchema = z.number()
    .int()
    .positive()
    .max(2147483647);

const idParamSchema = z.string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(idSchema);

const nameSchema = z.string()
    .trim()
    .min(1)
    .max(100)
    .refine(
        value => !value.includes("\u0000"),
        "Name contains an invalid character"
    );

const balanceSchema = z.number()
    .min(0)
    .max(9999999999.99)
    .refine(
        value => Math.round(value * 100) / 100 === value,
        "Maximum two decimal places are allowed"
    );

const amountSchema = balanceSchema.refine(
    value => value >= 0.01,
    "Amount must be positive"
);

const nameBodySchema = z.object({
    name: nameSchema
}).strict();

const recordBodySchema = z.object({
    user_id: idSchema,
    category_id: idSchema,
    amount: amountSchema
}).strict();

const topUpSchema = z.object({
    amount: amountSchema
}).strict();

const filterSchema = z.object({
    user_id: idParamSchema.optional(),
    category_id: idParamSchema.optional()
}).strict();

function validate(schema, value, message = "Invalid request") {
    const result = schema.safeParse(value);

    if (!result.success) {
        throw new ApiError(
            400,
            "invalid_request",
            message,
            result.error.issues.map(issue => ({
                field: issue.path.join("."),
                message: issue.message
            }))
        );
    }

    return result.data;
}

module.exports = {
    idSchema,
    idParamSchema,
    nameSchema,
    balanceSchema,
    amountSchema,
    nameBodySchema,
    recordBodySchema,
    topUpSchema,
    filterSchema,
    validate
};
