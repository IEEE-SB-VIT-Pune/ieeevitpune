import mongoose, { Schema } from "mongoose";

const OpexApplicationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    // Section 1: Personal Details
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
    },
    branch: {
      type: String,
      required: [true, "Branch is required"],
      trim: true,
    },
    branchAndDivision: {
      type: String,
      default: "",
      trim: true,
    },
    contactNumber: {
      type: String,
      required: [true, "Contact number is required"],
      trim: true,
    },
    collegeEmail: {
      type: String,
      required: [true, "College Email ID is required"],
      lowercase: true,
      trim: true,
    },
    // Section 2: Domain Preferences
    domains: {
      type: [String],
      required: [true, "At least one domain must be selected"],
    },
    firstPreference: {
      type: String,
      default: "",
      trim: true,
    },
    secondPreference: {
      type: String,
      default: "",
      trim: true,
    },
    thirdPreference: {
      type: String,
      default: "",
      trim: true,
    },
    // Section 3: General Questions
    aboutAndWhyIeee: {
      type: String,
      required: [true, "Please tell us about yourself and why you want to join IEEE"],
      trim: true,
    },
    skillsForDomain: {
      type: String,
      required: [true, "Please describe the skills or qualities you bring"],
      trim: true,
    },
    ideaOrInitiative: {
      type: String,
      required: [true, "Please share one idea or initiative you would like to introduce"],
      trim: true,
    },
    additionalThoughts: {
      type: String,
      default: "",
      trim: true,
    },
    // Optional dynamic admin-configured extra questions
    customAnswers: {
      type: Schema.Types.Mixed,
      default: {},
    },
    campaign: {
      type: String,
      default: "OPEX_FY",
      trim: true,
    },
    googleSheetSynced: {
      type: Boolean,
      default: false,
    },
    googleSheetSyncedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "opex_applications",
  }
);

export const OpexApplication =
  mongoose.models.OpexApplication ||
  mongoose.model("OpexApplication", OpexApplicationSchema);

export default OpexApplication;
