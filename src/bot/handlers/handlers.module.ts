import { Module } from "@nestjs/common";
import { ParserModule } from "../parser/parser.module";
import { PostsModule } from "../posts/posts.module";
import { MessageHandler } from "./message.handler";
import { CommandHandler } from "./command.handler";

@Module({

    imports:[
        ParserModule,
        PostsModule,
    ],

    providers:[
        MessageHandler,
        CommandHandler,
    ],

    exports:[
        MessageHandler,
        CommandHandler,
    ]

})
export class HandlersModule{}